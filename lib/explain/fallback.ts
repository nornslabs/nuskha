import { isAbsent, isUnclear } from "@/lib/field-state";
import type { Language, Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { EXPLANATION_COPY } from "./copy";

export type FixedExplanation = {
  summary: string;
  medicines: Array<{ name: string; sentence: string }>;
};

type Copy = (typeof EXPLANATION_COPY)[Language];
type DetailKey = keyof Copy["fields"];

const DETAILS: DetailKey[] = ["name", "strength", "form", "dose", "frequency", "foodTiming", "otherInstructions", "days"];
/** The patient needs these two, so their absence is said. Any other absent detail is left out. */
const ESSENTIAL: DetailKey[] = ["frequency", "days"];

/** Words for how often, for a medicine whose times a day are known. */
type HowOften = (medicine: Medicine, language: Language) => string;

const countOnly: HowOften = ({ timesPerDay }, language) => EXPLANATION_COPY[language].timesPerDay(timesPerDay.value ?? 0);

function actionSentence(medicine: Medicine, language: Language, howOften: HowOften): string | null {
  const copy = EXPLANATION_COPY[language];
  const actions: string[] = [];
  if (medicine.dose.state === "ok" && medicine.dose.value) actions.push(medicine.dose.value);
  if (medicine.form.state === "ok" && medicine.form.value) actions.push(medicine.form.value);
  if (medicine.whenNeeded.state === "ok" && medicine.whenNeeded.value) actions.push(copy.whenNeeded);
  else if (medicine.timesPerDay.state === "ok" && medicine.timesPerDay.value !== null) {
    actions.push(howOften(medicine, language));
  }
  if (medicine.foodTiming.state === "ok" && medicine.foodTiming.value) {
    const written = medicine.foodTiming.value;
    const known: Record<string, string> = { before: copy.beforeFood, after: copy.afterFood };
    // Any other wording is said as written: it must not become "after food" (S1).
    actions.push(known[written.toLocaleLowerCase()] ?? written);
  }
  if (medicine.otherInstructions.state === "ok" && medicine.otherInstructions.value) {
    actions.push(medicine.otherInstructions.value);
  }
  return actions.length ? `${copy.take} ${actions.join(", ")}.` : null;
}

/** A frequency we could read but are unsure of, or cannot count, is read out as written. */
export function writtenFrequency({ frequency, timesPerDay, whenNeeded }: Medicine): string | null {
  const counted = whenNeeded.value || (timesPerDay.state === "ok" && timesPerDay.value !== null);
  return frequency.state === "check" && !counted ? frequency.value : null;
}

function warningSentences(medicine: Medicine, copy: Copy): string[] {
  const written = writtenFrequency(medicine);
  const named = (keys: DetailKey[]) => keys.map((key) => copy.fields[key]).join(", ");
  const unclear = DETAILS.filter((key) => isUnclear(medicine[key]) && !(key === "frequency" && written));
  const absent = ESSENTIAL.filter((key) => isAbsent(medicine[key]));
  return [
    written ? copy.seemsToSay(written.replace(/[.!?।]+$/u, "")) : null,
    unclear.length ? copy.notClear(named(unclear)) : null,
    written || unclear.length ? copy.confirm : null,
    absent.length ? copy.notWritten(named(absent)) : null,
  ].filter((sentence): sentence is string => sentence !== null);
}

function fallbackMedicine(medicine: Medicine, language: Language, howOften: HowOften): { name: string; sentence: string } {
  const copy = EXPLANATION_COPY[language];
  const name = medicine.name.value ?? "";
  const strength = medicine.strength.state === "ok" ? medicine.strength.value : null;
  const title = [name, strength].filter(Boolean).join(", ");
  const sentences = [
    title ? `${title}.` : null,
    actionSentence(medicine, language, howOften),
    medicine.days.state === "ok" && medicine.days.value !== null ? `${copy.days(medicine.days.value)}.` : null,
    ...warningSentences(medicine, copy),
    medicine.conflict ? TEXT.scan.conflictNote : null,
  ];

  return { name, sentence: sentences.filter(Boolean).join(" ") };
}

export function fixedExplanation(medicines: Medicine[], language: Language, howOften = countOnly): FixedExplanation {
  const copy = EXPLANATION_COPY[language];
  if (medicines.length === 0) return { summary: copy.noMedicines, medicines: [] };
  return {
    summary: copy.summary,
    medicines: medicines.map((medicine) => fallbackMedicine(medicine, language, howOften)),
  };
}
