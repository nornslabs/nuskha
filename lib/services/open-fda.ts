// American medicine labels, from openFDA. Only the medicine's name is sent (R12.18).
import "server-only";
import { z } from "zod";
import { baseOf, hasSalt, labelNames } from "@/lib/medicine-info/names";
import type { MedicineLabelService } from "./types";

const LABELS_URL = "https://api.fda.gov/drug/label.json";
const TIMEOUT_MS = 4_000;
/** Makers' labels differ, so several are compared. A label is about 100 KB, and a tenth of that as it is sent. */
const LABELS = 10;
/** Prescription medicines before those sold over the counter, whose labels say less. */
const ORDER = "openfda.product_type.exact:desc";

const foundSchema = z.object({ results: z.array(z.unknown()) });
const nothingFoundSchema = z.object({ error: z.object({ code: z.literal("NOT_FOUND") }) });

const isNamed = (field: "generic_name" | "substance_name", name: string) => `openfda.${field}.exact:"${name.toUpperCase()}"`;

/** The ingredient alone. Some labels give the salt only with the substance. */
function searchForOne(ingredient: string): string {
  if (!hasSalt(ingredient)) return `(${labelNames(ingredient).map((name) => isNamed("generic_name", name)).join(" OR ")})`;
  const withSubstance = `(${isNamed("generic_name", baseOf(ingredient))} AND ${isNamed("substance_name", ingredient)})`;
  return `(${isNamed("generic_name", ingredient)} OR ${withSubstance})`;
}

function searchFor(ingredients: readonly string[]): string {
  const names = ingredients.length === 1
    ? searchForOne(ingredients[0])
    : ingredients.map((name) => `openfda.generic_name:"${baseOf(name).toUpperCase()}"`).join(" AND ");
  return `${names} AND openfda.route.exact:"ORAL"`;
}

/** As the user name, so that the key stays out of addresses and logs. */
function credentials(): HeadersInit {
  const key = process.env.OPENFDA_API_KEY;
  return key ? { authorization: `Basic ${btoa(`${key}:`)}` } : {};
}

/** P4: the address holds the medicine, so only a code travels on. */
const failed = (code: string | number) => Object.assign(new Error("openfda label lookup failed"), { code });

export const openFda: MedicineLabelService = {
  async find(ingredients) {
    const url = new URL(LABELS_URL);
    url.searchParams.set("search", searchFor(ingredients));
    url.searchParams.set("limit", String(LABELS));
    url.searchParams.set("sort", ORDER);

    let status: number;
    let body: unknown;
    try {
      const response = await fetch(url, { headers: credentials(), cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      status = response.status;
      body = await response.json().catch(() => null);
    } catch (error) {
      throw failed(error instanceof Error ? error.name : "unknown");
    }
    if (status === 404 && nothingFoundSchema.safeParse(body).success) return [];
    if (status !== 200) throw failed(status);
    const found = foundSchema.safeParse(body);
    if (!found.success) throw failed("unexpected_shape");
    return found.data.results;
  },
};
