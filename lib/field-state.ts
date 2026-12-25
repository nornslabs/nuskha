import type { Field } from "@/lib/records";

/** Nothing was written on the paper for this. */
export function isAbsent({ value, state }: Field<unknown>): boolean {
  return value === null && state === "missing";
}

/** Something is written there, but we are not sure what it says. */
export function isUnclear(field: Field<unknown>): boolean {
  return field.state !== "ok" && !isAbsent(field);
}
