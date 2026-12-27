// openFDA drug label lookup with DB cache (A7, R12.15-R12.19).
import "server-only";
import type { MedicineInfoRecord, MedicineInfoService } from "@/lib/services/types";
import { getServices } from "@/lib/services";
import { applyAlias, combinationIngredients, normalizeMedicineKey } from "./aliases";

const OPENFDA_URL = "https://api.fda.gov/drug/label.json";
const TIMEOUT_MS = 5_000;
const MAX_SNIPPET = 500;

type OpenFdaLabel = {
  openfda?: {
    generic_name?: string[];
    brand_name?: string[];
    substance_name?: string[];
  };
  indications_and_usage?: string[];
  adverse_reactions?: string[];
  drug_and_or_laboratory_test_interactions?: string[];
  information_for_patients?: string[];
};

const clip = (items?: string[]): string[] =>
  (items ?? [])
    .map((s) => s.replace(/\s+/g, " ").trim().slice(0, MAX_SNIPPET))
    .filter(Boolean)
    .slice(0, 2);

/** Verifies exact match, or that every ingredient of a combination matches (R12.16, R12.17). */
function matchesExact(label: OpenFdaLabel, queryName: string): boolean {
  const generics = [
    ...(label.openfda?.generic_name ?? []),
    ...(label.openfda?.substance_name ?? []),
  ].map((s) => s.toLowerCase());
  const brands = (label.openfda?.brand_name ?? []).map((s) => s.toLowerCase());
  const allNames = [...generics, ...brands];

  const ingredients = combinationIngredients(queryName);
  if (ingredients.length > 1) {
    // Combination: every ingredient must appear in the label's generic/substance names.
    return generics.some((g) => ingredients.every((ing) => g.includes(ing)));
  }

  const target = applyAlias(queryName);
  return allNames.some((n) => normalizeMedicineKey(n) === target || normalizeMedicineKey(n) === normalizeMedicineKey(queryName));
}

async function fetchOpenFda(medicineName: string): Promise<MedicineInfoRecord | null> {
  const query = applyAlias(medicineName);
  if (!query) return null;

  const ingredients = combinationIngredients(query);
  const searchExpr =
    ingredients.length > 1
      ? ingredients.map((ing) => `openfda.generic_name:"${ing}"`).join("+AND+")
      : `openfda.generic_name:"${query}"+OR+openfda.brand_name:"${query}"`;

  const url = new URL(OPENFDA_URL);
  url.searchParams.set("search", searchExpr);
  url.searchParams.set("limit", "5");
  if (process.env.OPENFDA_API_KEY) url.searchParams.set("api_key", process.env.OPENFDA_API_KEY);

  const response = await fetch(url.toString(), { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) return null;
  const data = (await response.json()) as { results?: OpenFdaLabel[] };
  const matched = (data.results ?? []).find((label) => matchesExact(label, medicineName));
  if (!matched) return null;

  // R12.15: Never extract dosage, dosage table, or overdose fields.
  return {
    key: applyAlias(medicineName),
    name: medicineName,
    uses: clip(matched.indications_and_usage),
    sideEffects: clip(matched.adverse_reactions),
    food: clip(matched.drug_and_or_laboratory_test_interactions),
    patientInfo: clip(matched.information_for_patients),
  };
}

export const openFdaMedicineInfo: MedicineInfoService = {
  async ping() {
    // No network ping required for optional openFDA lookup.
  },

  async lookup(medicineName: string): Promise<MedicineInfoRecord | null> {
    const key = applyAlias(medicineName);
    if (!key) return null;

    const database = getServices().database;
    const cached = await database.findMedicineInfo(key).catch(() => null);
    if (cached) return cached;

    try {
      const fetched = await fetchOpenFda(medicineName);
      if (fetched) await database.saveMedicineInfo(fetched).catch(() => undefined);
      return fetched;
    } catch {
      return null;
    }
  },
};
