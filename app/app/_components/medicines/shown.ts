import type { Language, Message, SavedPrescription } from "@/lib/records";
import { TEXT } from "@/lib/text";
import type { Explanation, Scan } from "../scan-api";

/** What the Medicines screen shows, from a real result or from sample data. */
export type Shown = Explanation & {
  /** Null for sample data. */
  scan: Scan | null;
  person: string | null;
  language: Language;
  messages: readonly Message[];
};

export function fromSample(sample: SavedPrescription): Shown {
  return {
    scan: null,
    person: sample.person,
    language: sample.language,
    messages: sample.messages,
    summary: sample.explanationSummary ?? "",
    safetyLine: sample.safetyLine ?? TEXT.safetyLine,
    medicines: sample.medicines,
    notSurePrescription: sample.notSurePrescription,
    partial: false,
  };
}
