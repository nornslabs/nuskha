import type { Language, Medicine } from "@/lib/records";
import { EXPLANATION_COPY } from "./copy";

export type FixedExplanation = {
  summary: string;
  medicines: Array<{ name: string; sentence: string }>;
};

function fallbackMedicine(medicine: Medicine, language: Language): { name: string; sentence: string } {
  const copy = EXPLANATION_COPY[language];
  const name = medicine.name.value ?? "";
  const strength = medicine.strength.state === "ok" ? medicine.strength.value : null;
  const nameSentence = [name, strength].filter(Boolean).join(", ") || copy.uncertain;

  const actions: string[] = [];
  if (medicine.dose.state === "ok" && medicine.dose.value) actions.push(medicine.dose.value);
  if (medicine.form.state === "ok" && medicine.form.value) actions.push(medicine.form.value);
  if (medicine.whenNeeded.state === "ok" && medicine.whenNeeded.value) actions.push(copy.whenNeeded);
  else if (medicine.timesPerDay.state === "ok" && medicine.timesPerDay.value !== null) {
    actions.push(copy.timesPerDay(medicine.timesPerDay.value));
  }
  if (medicine.foodTiming.state === "ok" && medicine.foodTiming.value) {
    actions.push(medicine.foodTiming.value.toLocaleLowerCase() === "before" ? copy.beforeFood : copy.afterFood);
  }
  if (medicine.otherInstructions.state === "ok" && medicine.otherInstructions.value) {
    actions.push(medicine.otherInstructions.value);
  }
  const actionSentence = actions.length
    ? `${copy.take} ${actions.join(", ")}.`
    : copy.uncertain;
  const duration = medicine.days.state === "ok" && medicine.days.value !== null
    ? copy.days(medicine.days.value)
    : copy.durationNotClear;
  const needsReview = [medicine.name, medicine.strength, medicine.form, medicine.dose, medicine.frequency, medicine.foodTiming, medicine.otherInstructions]
    .some((field) => field.state !== "ok");
  const durationText = duration.replace(/[.!?।]+$/u, "");
  const uncertaintyText = copy.uncertain.replace(/[.!?।]+$/u, "");
  const uncertaintyClause = language === "en-IN"
    ? uncertaintyText[0].toLocaleLowerCase() + uncertaintyText.slice(1)
    : uncertaintyText;
  const closingSentence = `${durationText}${needsReview ? `; ${uncertaintyClause}` : ""}.`;

  return { name, sentence: `${nameSentence}. ${actionSentence} ${closingSentence}`.trim() };
}

export function fixedExplanation(medicines: Medicine[], language: Language): FixedExplanation {
  const copy = EXPLANATION_COPY[language];
  if (medicines.length === 0) return { summary: copy.noMedicines, medicines: [] };
  return {
    summary: copy.summary,
    medicines: medicines.map((medicine) => fallbackMedicine(medicine, language)),
  };
}
