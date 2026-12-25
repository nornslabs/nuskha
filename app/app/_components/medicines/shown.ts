import type { Language, Message, SavedPrescription } from "@/lib/records";
import { TEXT } from "@/lib/text";
import type { Explanation, Scan } from "../scan-api";

/** What the Medicines screen shows, from a real result or from sample data. */
export type Shown = Explanation & {
  /** Null for sample data. */
  scan: Scan | null;
  /** Names the questions asked about this prescription. */
  conversation: string;
  person: string | null;
  language: Language;
  messages: readonly Message[];
  /** A ready-made result: marked "Demo", with no sound and no questions. */
  demo?: boolean;
};

export function fromReal(scan: Scan, explanation: Explanation, person: string | null = null): Shown {
  return { ...explanation, scan, conversation: scan.id, person, messages: [] };
}

export function fromSample(sample: SavedPrescription): Shown {
  return {
    scan: null,
    conversation: sample.id,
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
