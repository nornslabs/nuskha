// Hand-checked Indian -> American generic name aliases and candidate extraction (A7).
import type { Medicine } from "@/lib/records";

const ALIASES: Readonly<Record<string, string>> = {
  paracetamol: "acetaminophen",
  salbutamol: "albuterol",
  glibenclamide: "glyburide",
  frusemide: "furosemide",
  lignocaine: "lidocaine",
  adrenaline: "epinephrine",
  noradrenaline: "norepinephrine",
  pethidine: "meperidine",
};

const FORM_OR_STRENGTH = /\b(?:\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?|iu|%)|tab(?:let)?s?|cap(?:sule)?s?|syrup|drops?|gel|cream|sr|er|xr|cr)\b/gi;

/** Normalizes a medicine name for cache keys and openFDA queries. */
export function normalizeMedicineKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(FORM_OR_STRENGTH, " ")
    .replace(/[^a-z0-9+/&\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits a combination medicine into its individual ingredients, or returns [single]. */
export function combinationIngredients(name: string): string[] {
  return name
    .split(/\s*(?:\+|\/|&|\band\b|\bwith\b)\s*/i)
    .map((part) => normalizeMedicineKey(part))
    .filter(Boolean)
    .map((part) => ALIASES[part] ?? part);
}

/** Applies the hand-checked Indian -> American alias list to a single or combination name. */
export function applyAlias(name: string): string {
  const parts = combinationIngredients(name);
  if (parts.length > 1) return parts.join(" + ");
  const key = normalizeMedicineKey(name);
  return ALIASES[key] ?? key;
}

/**
 * Candidate names to look up for a medicine on the paper (A7):
 * generic name first if written with confidence, else name as written, then alias.
 */
export function lookupCandidates(medicine: Medicine): string[] {
  const raw =
    (medicine.genericName.state === "ok" && medicine.genericName.value?.trim()) ||
    (medicine.name.state === "ok" && medicine.name.value?.trim()) ||
    "";
  if (!raw) return [];
  const base = normalizeMedicineKey(raw);
  if (!base) return [];
  const aliased = applyAlias(base);
  return aliased !== base ? [base, aliased] : [base];
}
