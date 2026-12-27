import { isAbsent } from "@/lib/field-state";
import type { Timing } from "@/lib/normalise";
import type { Field, Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";

// What a medicine card says, worked out from a saved record (S1: never guess).

const WORDS = TEXT.medicine;
const FRACTIONS: Record<number, string> = { 0.25: "¼", 0.5: "½", 0.75: "¾" };

export const DOSE_TIMES = ["morning", "noon", "night"] as const;
export type DoseTime = (typeof DOSE_TIMES)[number];
export type DoseUnit = keyof typeof TEXT.medicine.units;

/** One line of the card. `warning` marks a value that is not certain. */
export type CardLine = { text: string; warning: boolean };

function line<T>(name: string, { value, state }: Field<T>, format: (value: T) => string): CardLine {
  // Only an empty value marked missing was not on the paper. Any other state
  // means something was written there, even if it could not be read.
  if (value === null && state === "missing") return { text: WORDS.notWritten(name), warning: true };
  if (value === null || state === "missing") return { text: WORDS.unclear(name), warning: true };
  if (state === "check") return { text: WORDS.confirm(format(value)), warning: true };
  return { text: format(value), warning: false };
}

const asWritten = (value: string) => value;
// Records keep food timing as free text; only the two known timings are reworded.
const FOOD_WORDS = new Map<string, string>(Object.entries(WORDS.food satisfies Record<Timing, string>));
const foodWords = (value: string) => FOOD_WORDS.get(value) ?? value;

/** A detail that is left out, not asked about, when the paper has none. */
function optionalLine(name: string, field: Field<string>, format: (value: string) => string) {
  return isAbsent(field) ? null : line(name, field, format);
}

/** The morning, noon and night amounts, or null when boxes must not be drawn. */
export function shownBoxes({ boxes, whenNeeded }: Medicine) {
  return whenNeeded.value || boxes.state === "missing" ? null : boxes.value;
}

/** Said instead of the boxes: the paper gives no times, or they are not understood. */
function frequencyLine({ frequency, timesPerDay, whenNeeded }: Medicine): CardLine {
  const name = WORDS.fields.frequency;
  if (frequency.state === "missing") return line(name, frequency, asWritten);
  if (whenNeeded.value) return line(name, whenNeeded, () => WORDS.whenNeeded);
  if (timesPerDay.state === "ok" && timesPerDay.value !== null) return line(name, timesPerDay, WORDS.timesPerDay);
  // Anything else is shown as written, to be confirmed.
  return line(name, { value: frequency.value, state: "check" }, asWritten);
}

export function medicineLines(medicine: Medicine) {
  const { fields } = WORDS;
  const boxes = shownBoxes(medicine);
  return {
    name: line(fields.name, medicine.name, asWritten),
    strength: optionalLine(fields.strength, medicine.strength, asWritten),
    food: optionalLine(fields.food, medicine.foodTiming, foodWords),
    days: line(fields.days, medicine.days, WORDS.days),
    // With boxes, a line is only needed to ask for them to be confirmed.
    frequency: !boxes
      ? frequencyLine(medicine)
      : medicine.boxes.state === "check"
        ? line(fields.frequency, medicine.frequency, asWritten)
        : null,
  };
}

/** What only the sheet about one medicine shows. A form that was not written is left out. */
export function detailLines({ form, originalLine }: Medicine) {
  const { fields } = TEXT.detail;
  return {
    form: optionalLine(fields.form, form, asWritten),
    originalLine: line(fields.originalLine, originalLine, asWritten),
  };
}

/**
 * How many of a medicine's details the patient is asked to check. What is simply
 * not on the paper is not one of them: there is nothing to confirm.
 */
export function detailsToConfirm(medicine: Medicine): number {
  const lines = medicineLines(medicine);
  return (Object.keys(lines) as (keyof typeof lines)[]).filter((key) => {
    const found = lines[key];
    return found?.warning && found.text !== WORDS.notWritten(WORDS.fields[key]);
  }).length;
}

/** The word for one dose. Only a form clearly read from the paper is named. */
export function doseUnit({ form }: Medicine): DoseUnit {
  const written = form.state === "ok" ? form.value?.toLowerCase().replace(/\.$/, "") : undefined;
  if (written === "tab" || written === "tablet" || written === "tablets") return "tablet";
  if (written === "cap" || written === "capsule" || written === "capsules") return "capsule";
  return "dose";
}

/** What a time's dot is called: "Morning, 1 tablet" or "Noon, none" (R2.7). */
export function doseLabel(time: DoseTime, amount: number, unit: DoseUnit) {
  const name = WORDS.times[time];
  return amount > 0 ? WORDS.dot(name, formatAmount(amount), WORDS.units[unit], amount > 1) : WORDS.noDose(name);
}

export function formatAmount(amount: number) {
  const whole = Math.floor(amount);
  const fraction = FRACTIONS[amount - whole];
  return fraction ? `${whole || ""}${fraction}` : String(amount);
}
