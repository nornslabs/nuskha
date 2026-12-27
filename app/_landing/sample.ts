// The three made-up medicines that the hero, the board and the word section share.
import type { DoseTime } from "@/lib/design/medicine-lines";
import { TEXT } from "@/lib/text";

export type WordKind = "name" | "times" | "food" | "days";
/** One word on the paper, and what it means. */
export type PaperWord = { written: string; meaning: string };

export type SampleMedicine = {
  id: string;
  name: string;
  strength: string;
  /** Tablets at each time of day. */
  doses: Record<DoseTime, 0 | 1>;
  /** Null when the paper does not say. It is then left out, never pointed out (S1). */
  food: string | null;
  /** Null when the paper is not clear (S1). */
  days: number | null;
  paper: Record<Exclude<WordKind, "food" | "times">, PaperWord> & {
    times: PaperWord & { short: string };
    food: PaperWord | null;
  };
};

const { food, days } = TEXT.medicine;
const { pantoprazole, metformin, telmisartan } = TEXT.landing.medicines;

const PANTOPRAZOLE: SampleMedicine = {
  ...pantoprazole,
  id: "pantoprazole",
  doses: { morning: 1, noon: 0, night: 0 },
  food: food.Before,
  days: 15,
};

export const METFORMIN: SampleMedicine = {
  ...metformin,
  id: "metformin",
  doses: { morning: 1, noon: 0, night: 1 },
  food: food.After,
  days: 30,
};

const TELMISARTAN: SampleMedicine = {
  ...telmisartan,
  id: "telmisartan",
  doses: { morning: 1, noon: 0, night: 0 },
  food: null,
  days: null,
};

/** In the order of the paper. */
export const SAMPLE_MEDICINES: readonly SampleMedicine[] = [PANTOPRAZOLE, METFORMIN, TELMISARTAN];

export const WORD_KINDS: readonly WordKind[] = ["name", "times", "food", "days"];

/** The words written on a medicine's line, left to right. */
export function wordsOnPaper({ paper }: SampleMedicine) {
  return WORD_KINDS.flatMap((kind) => {
    const word = paper[kind];
    return word ? [{ kind, ...word }] : [];
  });
}

/** "15 days", or null when the paper is not clear. */
export const daysText = (medicine: SampleMedicine) => (medicine.days === null ? null : days(medicine.days));
