import { z } from "zod";
import type { ConfidenceState } from "@/lib/confidence";

/**
 * The data shapes from the product rules, as the database service saves them.
 * They are schemas so that what comes from outside the code can be checked.
 */

const confidenceState = z.enum(["ok", "check", "missing"] satisfies ConfidenceState[]);

/** A value read from the paper, and how sure we are of it. */
const field = <T extends z.ZodType>(value: T) =>
  z.object({ value: value.nullable(), state: confidenceState });

export type Field<T> = { value: T | null; state: ConfidenceState };

const isoTime = z.iso.datetime({ offset: true }).transform((time) => new Date(time).toISOString());

export const medicineSchema = z.object({
  name: field(z.string()),
  genericName: field(z.string()),
  strength: field(z.string()),
  form: field(z.string()),
  dose: field(z.string()),
  /** As written on the paper. */
  frequency: field(z.string()),
  timesPerDay: field(z.number()),
  /** Morning, noon, night. */
  boxes: field(z.tuple([z.number(), z.number(), z.number()])),
  whenNeeded: field(z.boolean()),
  foodTiming: field(z.string()),
  days: field(z.number()),
  otherInstructions: field(z.string()),
  originalLine: field(z.string()),
  bbox: z
    .object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
      width: z.number().min(0).max(1),
      height: z.number().min(0).max(1),
    })
    .nullable()
    .optional(),
  spokenSentence: z.string().nullable(),
  clipPath: z.string().nullable(),
  conflict: z.boolean().nullable().optional(),
  pageIndex: z.number().int().nonnegative().nullable().optional(),
});

export const messageSchema = z.object({
  sender: z.enum(["patient", "nuskha"]),
  text: z.string(),
  spoken: z.boolean(),
  grounded: z.boolean(),
  originalLine: z.string().nullable(),
  clipPath: z.string().nullable(),
});

export const languageSchema = z.enum([
  "en-IN", "hi-IN", "bn-IN", "mr-IN", "ta-IN", "te-IN",
  "kn-IN", "gu-IN", "pa-IN", "ml-IN", "od-IN",
]);

/** Who a prescription is for, as chosen or typed. Joiners are allowed: Indian scripts need them. */
export const personLabelSchema = z.string().trim().min(1).max(40).regex(/^[^\p{Cc}\p{Zl}\p{Zp}]+$/u);

/**
 * How far apart two choices of a name must be for the earlier one to be told from
 * the later. Closer than this, the time a request takes hides the order, and the
 * one that arrives last is kept.
 */
export const PERSON_ORDER_SLACK_MS = 60_000;

const statusSchema = z.enum([
  "uploaded", "checking", "rejected", "reading", "explaining", "ready", "failed",
]);

export const prescriptionSchema = z.object({
  /** Long and random (P3). */
  id: z.string(),
  /** ISO 8601, UTC. */
  createdAt: isoTime,
  /** Hash of the secret kept on the patient's device (P3). */
  secretHash: z.string(),
  /** Chosen by the user, never read from the paper. */
  person: z.string().nullable(),
  language: languageSchema,
  status: statusSchema,
  medicines: z.array(medicineSchema),
  summary: z.string().nullable(),
  explanationSummary: z.string().nullable(),
  safetyLine: z.string().nullable(),
  notSurePrescription: z.boolean(),
  docType: z.string().nullable().optional(),
  /** Where the photo is in file storage, until it is deleted. */
  photoPath: z.string().nullable(),
  conversationId: z.string().nullable().optional(),
  userId: z.string().nullable().optional(),
});

/** A prescription read back, with its conversation. */
export const savedPrescriptionSchema = prescriptionSchema.extend({
  messages: z.array(messageSchema),
});

/** What an answer was. All but "answer" end in, or are, a sentence of the app's own. */
export type AnswerKind = "answer" | "refusal" | "clarify" | "urgent" | "consult" | "no_info" | "unavailable" | "off_topic";

/** One line of the paper, as written, and the medicine it is about. */
export type PaperLine = { medicine: string; originalLine: string };

/** One piece of an answer. A null source is the app's own fixed sentence, which has no label. */
export type AnswerPart = {
  source: "prescription" | "general" | "memory" | null;
  text: string;
  /** The lines of the paper it rests on. */
  sources: PaperLine[];
};

export const offeredActionSchema = z.enum(["send_to_family", "set_reminder"]);
export type OfferedAction = z.infer<typeof offeredActionSchema>;

export const shareLinkSchema = z.object({
  token: z.string(),
  prescriptionId: z.string(),
  audioPath: z.string(),
  /** ISO 8601, UTC. */
  expiresAt: isoTime,
});

export type Medicine = z.infer<typeof medicineSchema>;
export type Message = z.infer<typeof messageSchema>;
export type Language = z.infer<typeof languageSchema>;
export type PrescriptionStatus = z.infer<typeof statusSchema>;
export type Prescription = z.infer<typeof prescriptionSchema>;
export type SavedPrescription = z.infer<typeof savedPrescriptionSchema>;
export type ShareLink = z.infer<typeof shareLinkSchema>;
