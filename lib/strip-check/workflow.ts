import extractionSchema from "@/config/extract-schema.json";
import { isAuthorizedPrescription } from "@/lib/access";
import { errorCode } from "@/lib/errors";
import { speechText } from "@/lib/explain/speech";
import { jobResults, jobStatus, speak, startRead } from "@/lib/sarvam/calls";
import type { Medicine } from "@/lib/records";
import { medicinesFromExtraction } from "@/lib/scan/medicine";
import { getServices } from "@/lib/services";
import type { SpeakRequest } from "@/lib/services/types";
import { TEXT } from "@/lib/text";
import { VOICE_BY_LANGUAGE } from "@/lib/voices";

const TERMINAL_STATES = new Set(["completed", "partially_completed", "failed"]);
const POLL_DELAY_MS = 500;
const MAX_POLLS = 24;

export type StripCheckStatus = "matched" | "not_on_prescription" | "unclear";

export type StripCheckResult = {
  turnId?: string;
  status: StripCheckStatus;
  detectedName: string | null;
  matchedMedicine: string | null;
  message: string;
  audioBase64: string | null;
};

const normalizeName = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(tab|tablet|cap|capsule|syrup|mg|ml|mcg)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** S1: only a name read with confidence is matched against, or said. */
function certainNames(medicines: readonly Medicine[]): string[] {
  return medicines.flatMap(({ name }) => {
    const value = name.state === "ok" ? name.value?.trim() : undefined;
    return value ? [value] : [];
  });
}

function findMatchingMedicine(detectedName: string, prescriptionNames: string[]): string | null {
  const normDetected = normalizeName(detectedName);
  if (!normDetected) return null;
  const detectedTokens = normDetected.split(" ").filter((t) => t.length >= 3);

  for (const candidate of prescriptionNames) {
    const normCandidate = normalizeName(candidate);
    if (!normCandidate) continue;
    if (normCandidate === normDetected) return candidate;
    if (normCandidate.includes(normDetected) || normDetected.includes(normCandidate)) return candidate;
    const candidateTokens = normCandidate.split(" ").filter((t) => t.length >= 3);
    if (candidateTokens.some((token) => detectedTokens.includes(token))) return candidate;
  }
  return null;
}

/**
 * Read a medicine strip photo in memory using sarvam-vision-v1, match against
 * the authorized prescription, and speak the result via bulbul:v4-flash.
 * Strip photos are never persisted (P1).
 */
export async function checkMedicineStrip(input: {
  id: string;
  secret: string | null;
  userId?: string | null;
  photo: { data: Buffer; filename: string; contentType: string };
}): Promise<StripCheckResult | null> {
  const services = getServices();
  const prescription = await services.database.findPrescription(input.id);
  if (!isAuthorizedPrescription(prescription, input.secret, input.userId)) {
    return null;
  }

  const job = await startRead({
    file: [{ data: input.photo.data, filename: input.photo.filename, contentType: input.photo.contentType }],
    schema: JSON.stringify(extractionSchema),
    language: prescription.language,
    mode: "basic",
    auto_orient: true,
  });

  let status = await jobStatus(job.job_id);
  let polls = 0;
  while (!TERMINAL_STATES.has(status.status) && polls < MAX_POLLS) {
    polls += 1;
    await new Promise((resolve) => setTimeout(resolve, POLL_DELAY_MS));
    status = await jobStatus(job.job_id);
  }

  let detectedName: string | null = null;
  if (status.status === "completed" || status.status === "partially_completed") {
    const extraction = await jobResults(job.job_id);
    const extracted = medicinesFromExtraction(extraction);
    detectedName = certainNames(extracted)[0] ?? null;
  }

  const prescriptionNames = certainNames(prescription.medicines);
  // With a name on the paper unread, "not on this prescription" cannot be said.
  const allNamesRead = prescriptionNames.length === prescription.medicines.length;

  let resultStatus: StripCheckStatus = "unclear";
  let matchedMedicine: string | null = null;
  let message = "I could not read the medicine name clearly on this strip. Please confirm with your pharmacist.";

  if (detectedName) {
    matchedMedicine = findMatchingMedicine(detectedName, prescriptionNames);
    if (matchedMedicine) {
      resultStatus = "matched";
      message = `This matches ${matchedMedicine} on your prescription. Confirm the dose and strength with your pharmacist before taking it.`;
    } else if (allNamesRead) {
      resultStatus = "not_on_prescription";
      message = `${detectedName} does not match any medicine on this prescription. Please confirm with your pharmacist before taking it.`;
    } else {
      message = "I could not read every medicine name on your prescription. Please confirm this strip with your pharmacist.";
    }
  }

  let audioBase64: string | null = null;
  try {
    const voice = VOICE_BY_LANGUAGE[prescription.language];
    const spoken = await speak({
      text: speechText(message),
      language_code: prescription.language,
      speaker: voice as SpeakRequest["speaker"],
      output_audio_codec: "wav",
      pace: 1,
    });
    audioBase64 = spoken.audios[0] ?? null;
  } catch {
    audioBase64 = null;
  }

  let turnId: string | undefined;
  try {
    const savedTurn = await services.database.saveScanTurn({
      scanId: input.id,
      userId: prescription.userId ?? input.userId ?? null,
      questionText: TEXT.medicines.stripCheck.question,
      answerText: message,
      answerAudioUrl: audioBase64 ? `data:audio/wav;base64,${audioBase64}` : null,
      grounded: resultStatus === "matched",
    });
    turnId = savedTurn.id;
  } catch (error) {
    console.error(`strip-check: saveScanTurn failed (${errorCode(error)})`);
  }

  return {
    ...(turnId ? { turnId } : {}),
    status: resultStatus,
    detectedName,
    matchedMedicine,
    message,
    audioBase64,
  };
}
