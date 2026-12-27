// What the paper says of each medicine, in the app's own words. The patient hears these and no others.
import { askCopy } from "@/lib/answer/copy";
import { sourceLines } from "@/lib/answer/grounding";
import { DOSE_TIMES, formatAmount } from "@/lib/design/medicine-lines";
import { EXPLANATION_COPY } from "@/lib/explain/copy";
import { timesOfDayIn } from "@/lib/explain/facts";
import { fixedExplanation } from "@/lib/explain/fallback";
import { foodTiming } from "@/lib/food-words";
import type { Timing } from "@/lib/normalise";
import { certainMedicine } from "@/lib/readable";
import { languageSchema, type AnswerPart, type Field, type Language, type Medicine } from "@/lib/records";

type EachTime<T> = readonly [T, T, T];

export type Schedule = {
  /** How many times a day, or null when the paper does not clearly say. */
  timesADay: number | null;
  /** How much in the morning, at noon and at night. Null when the paper names no time. */
  amounts: EachTime<number> | null;
  food: Timing | null;
};

const sure = <T>({ value, state }: Field<T>): T | null => (state === "ok" ? value : null);
const countOf = (named: EachTime<unknown>) => named.filter(Boolean).length;

/** Which of morning, noon and night a text names, in any of the languages. */
export function timesNamed(text: string): EachTime<boolean> {
  const found = languageSchema.options.map((language) => timesOfDayIn(text, language));
  const isNamed = (time: number) => found.some((times) => times[time]);
  return [isNamed(0), isNamed(1), isNamed(2)];
}

/** "Before" and "before" are both kept in records; anything else is as written. */
function foodOf(medicine: Medicine): Timing | null {
  const written = sure(medicine.foodTiming)?.trim().toLowerCase();
  if (written === "before") return "Before";
  if (written === "after") return "After";
  return written ? foodTiming(written) : null;
}

/** Only what was read with confidence. */
export function scheduleOf(saved: Medicine): Schedule {
  const medicine = certainMedicine(saved);
  const food = foodOf(medicine);
  if (sure(medicine.whenNeeded)) return { timesADay: null, amounts: null, food };
  const boxes = sure(medicine.boxes);
  // "2-0-2" is 4 tablets but 2 times a day.
  if (boxes) return { timesADay: countOf(boxes) || null, amounts: boxes, food };
  const timesADay = sure(medicine.timesPerDay);
  const [morning, noon, night] = timesNamed(sure(medicine.frequency) ?? "");
  // "Twice daily, not at night" names one time for two doses, so none is said.
  const fits = timesADay !== null && countOf([morning, noon, night]) === timesADay;
  return { timesADay, amounts: fits ? [Number(morning), Number(noon), Number(night)] : null, food };
}

/** "2 times a day (morning, night)", or null when the paper does not clearly say. */
export function howOften(medicine: Medicine, language: Language): string | null {
  const { timesADay, amounts } = scheduleOf(medicine);
  if (timesADay === null) return null;
  const count = timesADay === 1 && language === "en-IN" ? "once a day" : EXPLANATION_COPY[language].timesPerDay(timesADay);
  if (!amounts) return count;
  const names = askCopy(language).timesOfDay;
  const isOneEach = amounts.every((amount) => amount === 0 || amount === 1);
  const times = amounts.flatMap((amount, time) =>
    amount > 0 ? [isOneEach ? names[time] : `${names[time]} ${formatAmount(amount)}`] : []);
  return `${count} (${times.join(", ")})`;
}

/** "1-0-1" in plain words, since the model misreads it (#201). Left out when the paper is not clear. */
export function plainly(medicine: Medicine) {
  const words = howOften(medicine, "en-IN");
  const { amounts } = scheduleOf(medicine);
  return {
    ...(words ? { howOften: words } : {}),
    ...(amounts ? { timesOfDay: DOSE_TIMES.filter((_, time) => amounts[time] > 0) } : {}),
    ...(medicine.whenNeeded.state === "ok" && medicine.whenNeeded.value ? { onlyWhenNeeded: true } : {}),
  };
}

const ABSENT = { value: null, state: "missing" } as const;
const UNCLEAR = { value: null, state: "check" } as const;

/** The form goes with the dose, or after the strength, so that no sentence says "Take tablet". */
function withForm(medicine: Medicine): Medicine {
  const form = sure(medicine.form);
  const dose = sure(medicine.dose);
  if (!form) return medicine;
  if (dose) {
    const isInDose = dose.toLowerCase().includes(form.toLowerCase());
    return { ...medicine, form: ABSENT, dose: { value: isInDose ? dose : `${dose} ${form}`, state: "ok" } };
  }
  if (medicine.strength.state === "check") return medicine;
  return { ...medicine, form: ABSENT, strength: { value: [sure(medicine.strength), form].filter(Boolean).join(", "), state: "ok" } };
}

/** As the fixed explanation takes it: only what is certain, and the rest said to be unclear. */
function toSay(saved: Medicine): Medicine {
  const medicine = withForm(certainMedicine(saved));
  const { timesADay } = scheduleOf(saved);
  if (timesADay !== null) return { ...medicine, timesPerDay: { value: timesADay, state: "ok" } };
  // A frequency that was read but gives no count is never left out in silence.
  const isSilent = medicine.frequency.state === "ok" && !sure(medicine.whenNeeded);
  return { ...medicine, timesPerDay: ABSENT, frequency: isSilent ? UNCLEAR : medicine.frequency };
}

/** One sentence or more for each of these medicines, in the order given. */
export const sayMedicines = (medicines: Medicine[], language: Language): string =>
  fixedExplanation(medicines.map(toSay), language, (medicine) => howOften(medicine, language) ?? "")
    .medicines.map(({ sentence }) => sentence).join(" ");

/** The labelled part about these medicines, or none for no medicine. */
export function paperParts(medicines: Medicine[], indexes: number[], language: Language): AnswerPart[] {
  const sources = sourceLines(medicines, indexes);
  if (!sources) return [];
  return [{ source: "prescription", text: sayMedicines(indexes.map((index) => medicines[index]), language), sources }];
}
