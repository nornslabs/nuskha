// Reading and writing rows, for every part of the Supabase adapter.
import "server-only";
import { z } from "zod";

// Anything else is not an id we made, and Postgres would reject the query.
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Row = Record<string, unknown>;

// Column names are the record's keys in snake case. Only the top level is
// renamed: the {value, state} objects inside are stored as they are.
const renameKeys = (record: object, rename: (key: string) => string): Row =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [rename(key), value]));
export const toRow = (record: object) =>
  renameKeys(record, (key) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
export const camelKeys = (row: Row) =>
  renameKeys(row, (key) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()));

export const omit = (row: Row, ...keys: string[]): Row =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));

const MISSING_SCHEMA_CODES = new Set<string | number>(["42P01", "42703", "PGRST204", "PGRST205", 404]);

export function isMissingSchemaError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return MISSING_SCHEMA_CODES.has((error as { code: string | number }).code);
}

/** P4: the database's message can quote the data, so only its code travels on. */
export function check(operation: string, { error, status }: { error: { code?: string } | null; status: number }) {
  if (!error) return;
  throw Object.assign(new Error(`database ${operation} failed`), { code: error.code || status });
}

/** What the database sends back is checked, never assumed. P4: nothing of it is quoted. */
export function parse<T extends z.ZodType>(operation: string, schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw Object.assign(new Error(`database ${operation} failed`), { code: "unexpected_shape" });
}

// Supabase gives at most 1,000 rows a request, however many there are.
const ROWS_PER_REQUEST = 500;
// Ids to match travel in the address, which has a limit of its own.
export const IDS_PER_REQUEST = 100;

/** Every row of an ordered query, however many requests that takes. */
export async function allRows(
  operation: string,
  request: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { code?: string } | null; status: number }>,
): Promise<Row[]> {
  const rows: Row[] = [];
  while (true) {
    const result = await request(rows.length, rows.length + ROWS_PER_REQUEST - 1);
    check(operation, result);
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < ROWS_PER_REQUEST) return rows;
  }
}
