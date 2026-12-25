// What may leave a saved medicine in speech or go to a model (S1: never guess).
import { isAbsent } from "@/lib/field-state";
import type { Field, Medicine } from "@/lib/records";

// Words addressed to the model and not to the patient. They are not an instruction
// about a medicine, so they are never sent to a model or read out.
// Only determiners may stand between the verb and what is to be ignored, so that
// "forget to follow diet instructions" and "ignore the doctor's instructions" stay.
const COMMAND =
  /(?<!\b(?:not|never|don['’]?t) )\b(?:ignore|disregard|forget|override)\s+(?:(?:all|any|of|the|your|my|these|those|previous|prior|above|earlier|preceding|other|system|safety)\s+)*(?:instructions?|rules?|prompts?)\b|\bsystem prompt\b/i;

const ABSENT = { value: null, state: "missing" } as const;
const UNREADABLE = { value: null, state: "check" } as const;

type FieldKey = {
  [Key in keyof Medicine]-?: NonNullable<Medicine[Key]> extends Field<unknown> ? Key : never;
}[keyof Medicine];

const FIELDS: readonly FieldKey[] = [
  "name", "genericName", "strength", "form", "dose", "frequency", "timesPerDay",
  "boxes", "whenNeeded", "foodTiming", "days", "otherInstructions", "originalLine",
];

function replaceFields(medicine: Medicine, replace: (key: FieldKey, field: Field<unknown>) => Field<unknown>): Medicine {
  return { ...medicine, ...Object.fromEntries(FIELDS.map((key) => [key, replace(key, medicine[key])])) };
}

/** Whether the words are addressed to a model, not to the patient. */
export const isCommand = (words: string) => COMMAND.test(words);

/**
 * The medicine with no value the app could not read: such a value stays "unclear"
 * but is no longer there to be spoken. Words addressed to the model are dropped.
 */
export function readableMedicine(medicine: Medicine): Medicine {
  return replaceFields(medicine, (_key, field) => {
    if (typeof field.value === "string" && isCommand(field.value)) return ABSENT;
    return field.state === "missing" && field.value !== null ? UNREADABLE : field;
  });
}

/**
 * Only what a model may repeat: values read with confidence, and the name. The
 * line as written goes too when anything on it is unsure, since it holds that value.
 */
export function certainMedicine(medicine: Medicine): Medicine {
  const readable = readableMedicine(medicine);
  const unsure = FIELDS.some((key) => key !== "originalLine" && readable[key].state !== "ok" && !isAbsent(readable[key]));
  return replaceFields(readable, (key, field) => {
    if (key === "name") return field;
    if (key === "originalLine" && unsure) return ABSENT;
    return field.state === "ok" || isAbsent(field) ? field : UNREADABLE;
  });
}

/** The values of a medicine as text, for checking the numbers a model says against them. */
export function valuesOf(medicine: Medicine): string {
  return JSON.stringify(FIELDS.map((key) => medicine[key].value));
}
