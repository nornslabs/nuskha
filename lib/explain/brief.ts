import { isAbsent, isUnclear } from "@/lib/field-state";
import type { Field, Language, Medicine } from "@/lib/records";
import { certainMedicine } from "@/lib/readable";
import type { PaperDetails } from "@/lib/scan/paper";
import { EXPLANATION_COPY } from "./copy";
import { writtenFrequency } from "./fallback";

const DOSE_TIMES = ["morning", "noon", "night"];

/** The value, only when it was read with confidence. Anything else is left out. */
const sure = <T>({ value, state }: Field<T>): T | undefined => (state === "ok" && value !== null ? value : undefined);

function position(index: number, count: number): string {
  if (count === 1) return "only";
  if (index === 0) return "first";
  return index === count - 1 ? "last" : "middle";
}

/** When to take it, in plain facts. Empty when how often is unsure: fixed words say that. */
function howOften(medicine: Medicine, unsure: boolean, whenNeeded: string) {
  if (unsure) return {};
  // In the patient's own words: a flag's name ends up in what is said.
  if (sure(medicine.whenNeeded)) return { when: whenNeeded };
  const boxes = sure(medicine.boxes);
  if (!boxes) return { times_a_day: sure(medicine.timesPerDay), how_often: sure(medicine.frequency) };
  const taken = boxes.flatMap((amount, time) => (amount > 0 ? [{ at: DOSE_TIMES[time], amount }] : []));
  return {
    take_at: taken.map(({ at }) => at),
    amounts: taken.every(({ amount }) => amount === 1) ? undefined : taken.map(({ amount }) => amount),
  };
}

const LABELS = {
  strength: "strength", form: "form", dose: "dose", frequency: "how often",
  foodTiming: "food timing", days: "number of days", otherInstructions: "other instructions",
} as const;

function medicineBrief(medicine: Medicine, index: number, count: number, copy: (typeof EXPLANATION_COPY)[Language]) {
  const unsureFrequency = writtenFrequency(medicine) !== null;
  const certain = certainMedicine(medicine);
  const keys = (Object.keys(LABELS) as (keyof typeof LABELS)[]).filter((key) => !(key === "frequency" && unsureFrequency));
  const unclear = keys.filter((key) => isUnclear(certain[key])).map((key) => LABELS[key]);
  const notWritten = (["frequency", "days"] as const).filter((key) => isAbsent(certain[key])).map((key) => LABELS[key]);
  const food = sure(certain.foodTiming);
  const days = sure(certain.days);
  return {
    position: position(index, count),
    name: medicine.name.value ?? "",
    strength: sure(certain.strength),
    form: sure(certain.form),
    dose: sure(certain.dose),
    ...howOften(certain, unsureFrequency, copy.whenNeeded),
    food: food === "Before" ? copy.beforeFood : food === "After" ? copy.afterFood : food,
    for_days: days === undefined ? undefined : copy.days(days),
    other_instructions: sure(certain.otherInstructions),
    unclear: unclear.length ? unclear : undefined,
    not_written: notWritten.length ? notWritten : undefined,
  };
}

/** Everything the model is told about the paper. It never sees a value we are unsure of. */
export function brief(medicines: Medicine[], language: Language, paper: PaperDetails | undefined) {
  return {
    patient: paper?.patientName ? { name: paper.patientName, age: paper.patientAge ?? undefined } : undefined,
    doctor: paper?.doctorName ?? undefined,
    doctors_advice: paper?.advice ?? undefined,
    medicine_count: medicines.length,
    medicines: medicines.map((medicine, index) => medicineBrief(medicine, index, medicines.length, EXPLANATION_COPY[language])),
  };
}
