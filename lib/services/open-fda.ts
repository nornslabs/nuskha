// American medicine labels, from openFDA. Only the medicine's name is sent (R12.18).
import "server-only";
import { z } from "zod";
import { labelNames } from "@/lib/medicine-info/names";
import type { MedicineLabelService } from "./types";

const LABELS_URL = "https://api.fda.gov/drug/label.json";
const TIMEOUT_MS = 4_000;
/** A label is about 130 KB. A combination may come with others that hold more ingredients. */
const LABELS_OF_ONE = 1;
const LABELS_OF_COMBINATION = 3;

const foundSchema = z.object({ results: z.array(z.unknown()) });
const nothingFoundSchema = z.object({ error: z.object({ code: z.literal("NOT_FOUND") }) });

function searchFor(ingredients: readonly string[]): string {
  const names = ingredients.length === 1
    ? `(${labelNames(ingredients[0]).map((name) => `openfda.generic_name.exact:"${name}"`).join(" OR ")})`
    : ingredients.map((name) => `openfda.generic_name:"${name.toUpperCase()}"`).join(" AND ");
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
    url.searchParams.set("limit", String(ingredients.length === 1 ? LABELS_OF_ONE : LABELS_OF_COMBINATION));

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
