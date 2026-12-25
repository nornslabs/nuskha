import { z } from "zod";
import { confidenceState } from "@/lib/confidence";
import { canonicalInstruction } from "@/lib/normalise";
import { isCommand } from "@/lib/readable";

/** What the paper says besides its medicines, used to speak to the patient by name. */
export const paperSchema = z.strictObject({
  patientName: z.string().nullable(),
  patientAge: z.number().nullable(),
  doctorName: z.string().nullable(),
  advice: z.string().nullable(),
});

export type PaperDetails = z.infer<typeof paperSchema>;

const MAX_NAME = 60;
const MAX_ADVICE = 300;
const MAX_AGE = 120;

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** Only what was read clearly is kept: a wrong name is worse than none. */
export function paperFromExtraction(extraction: unknown): PaperDetails {
  const { result, annotations } = record(extraction);
  const clear = (key: string, maxLength: number): string | null => {
    const value = record(result)[key];
    const score = record(record(annotations)[key]).confidence;
    if (typeof value !== "string" || typeof score !== "number" || confidenceState(score) !== "ok") return null;
    const text = value.trim();
    return text && text.length <= maxLength && !isCommand(text) ? text : null;
  };
  const age = Number.parseInt(canonicalInstruction(clear("patient_age", MAX_NAME) ?? ""), 10);
  return {
    patientName: clear("patient_name", MAX_NAME),
    patientAge: age > 0 && age <= MAX_AGE ? age : null,
    doctorName: clear("doctor_name", MAX_NAME),
    advice: clear("general_advice", MAX_ADVICE),
  };
}
