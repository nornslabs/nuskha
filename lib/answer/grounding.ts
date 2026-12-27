// Whether an answer rests on the paper: what the model is told of it, and what its answer is checked against.
import { canonicalNumbersAndWords, supportedNumbers } from "@/lib/explain/compose";
import { certainMedicine, valuesOf } from "@/lib/readable";
import type { Language, Medicine, PaperLine } from "@/lib/records";

/** One medicine as a model may be told of it. */
export function modelSource(saved: Medicine, index: number) {
  const medicine = certainMedicine(saved);
  return {
    index,
    name: medicine.name,
    genericName: medicine.genericName,
    strength: medicine.strength,
    form: medicine.form,
    dose: medicine.dose,
    frequency: medicine.frequency,
    foodTiming: medicine.foodTiming,
    days: medicine.days,
    otherInstructions: medicine.otherInstructions,
    originalLine: medicine.originalLine,
  };
}

const namesOf = ({ name, genericName }: Medicine): string[] =>
  [name.value, genericName.value].filter((value): value is string => Boolean(value?.trim()));

export function questionMedicineIndexes(medicines: Medicine[], question: string): number[] {
  const normalized = question.toLocaleLowerCase();
  return medicines.flatMap((medicine, index) =>
    namesOf(medicine).some((name) => normalized.includes(name.toLocaleLowerCase())) ? [index] : []);
}

/** A question without the names in it, whose numbers are not amounts asked about. */
export function withoutMedicineNames(medicines: Medicine[], question: string, instead = " "): string {
  const names = medicines.flatMap(namesOf).map((name) => name.toLocaleLowerCase()).sort((a, b) => b.length - a.length);
  return names.reduce((left, name) => left.replaceAll(name, instead), question.toLocaleLowerCase());
}

/** The lines of the paper behind an answer, or null if it rests on none that exists. */
export function sourceLines(medicines: Medicine[], indexes: number[]): PaperLine[] | null {
  if (!indexes.length || indexes.some((index) => !medicines[index])) return null;
  return indexes.flatMap((index) => {
    const name = medicines[index].name.value;
    const { value: originalLine, state } = medicines[index].originalLine;
    if (state === "missing") return [];
    return name && originalLine ? [{ medicine: name, originalLine }] : [];
  });
}

/**
 * A number the cited medicines do not carry is invented. The count of medicines is
 * allowed only in an overview, so it cannot pass as one medicine's dose or days.
 * `known` holds other numbers the text may use.
 */
export function hasUnsupportedNumber(
  answerText: string,
  medicines: Medicine[],
  indexes: number[],
  named: number[],
  language: Language,
  known = "",
): boolean {
  const cited = indexes.map((index) => valuesOf(certainMedicine(medicines[index])));
  const isOverview = !named.length && indexes.length === medicines.length;
  const supported = new Set([
    ...supportedNumbers([...cited, known].join(" "), language),
    ...(isOverview ? [String(medicines.length)] : []),
  ]);
  return canonicalNumbersAndWords(answerText, language).some((number) => !supported.has(number));
}
