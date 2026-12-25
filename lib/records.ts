import type { ConfidenceState } from "@/lib/confidence";

/** The data shapes from the product rules, as the database service saves them. */

/** A value read from the paper, and how sure we are of it. */
export type Field<T> = { value: T | null; state: ConfidenceState };

export type Medicine = {
  name: Field<string>;
  genericName: Field<string>;
  strength: Field<string>;
  form: Field<string>;
  dose: Field<string>;
  /** As written on the paper. */
  frequency: Field<string>;
  timesPerDay: Field<number>;
  /** Morning, noon, night. */
  boxes: Field<[number, number, number]>;
  whenNeeded: Field<boolean>;
  foodTiming: Field<string>;
  days: Field<number>;
  otherInstructions: Field<string>;
  originalLine: Field<string>;
  spokenSentence: string | null;
  clipPath: string | null;
};

export type Message = {
  sender: "patient" | "nuskha";
  text: string;
  spoken: boolean;
  grounded: boolean;
  originalLine: string | null;
  clipPath: string | null;
};

export type Language =
  | "en-IN" | "hi-IN" | "bn-IN" | "mr-IN" | "ta-IN" | "te-IN"
  | "kn-IN" | "gu-IN" | "pa-IN" | "ml-IN" | "od-IN";

export type PrescriptionStatus =
  | "uploaded" | "checking" | "rejected" | "reading" | "explaining" | "ready" | "failed";

export type Prescription = {
  /** Long and random (P3). */
  id: string;
  /** ISO 8601, UTC. */
  createdAt: string;
  /** Hash of the secret kept on the patient's device (P3). */
  secretHash: string;
  /** Chosen by the user, never read from the paper. */
  person: string | null;
  language: Language;
  status: PrescriptionStatus;
  medicines: Medicine[];
  summary: string | null;
  safetyLine: string | null;
  notSurePrescription: boolean;
  /** Where the photo is in file storage, until it is deleted. */
  photoPath: string | null;
};

/** A prescription read back, with its conversation. */
export type SavedPrescription = Prescription & { messages: Message[] };

export type ShareLink = {
  token: string;
  prescriptionId: string;
  audioPath: string;
  /** ISO 8601, UTC. */
  expiresAt: string;
};
