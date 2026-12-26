import { randomUUID } from "node:crypto";
import { isAuthorizedPrescription } from "@/lib/access";
import type { Language, Prescription, SavedPrescription } from "@/lib/records";
import type { ScanWorkflowRecord } from "@/lib/scan/types";
import { buildDoseTimeline } from "@/lib/schedule/timeline";
import { getServices } from "@/lib/services";
import { deleteFiles, listFiles } from "@/lib/services/files";
import { SAFETY_LINE_BY_LANGUAGE } from "./copy";
import { explainMedicines } from "./compose";

const LEASE_SECONDS = 90;

export type ExplanationResult = {
  id: string;
  status: "ready" | "explaining";
  language: Language;
  summary: string | null;
  safetyLine: string | null;
  medicines: Prescription["medicines"];
  /** The app warns about these two over the result (R3.1). */
  notSurePrescription: boolean;
  partial: boolean;
  cached: boolean;
};

function explanationResult(
  prescription: SavedPrescription,
  workflow: ScanWorkflowRecord | null,
  cached: boolean,
): ExplanationResult {
  return {
    id: prescription.id,
    status: prescription.explanationSummary ? "ready" : "explaining",
    language: prescription.language,
    summary: prescription.explanationSummary,
    safetyLine: prescription.safetyLine,
    medicines: prescription.medicines,
    notSurePrescription: prescription.notSurePrescription,
    partial: workflow?.state.partial ?? false,
    cached,
  };
}

/** A language change is still being written: none of the old words are given out (R3.17). */
function pendingResult(
  prescription: SavedPrescription,
  workflow: ScanWorkflowRecord,
  language: Language,
): ExplanationResult {
  const medicines = prescription.medicines.map((medicine) => ({ ...medicine, spokenSentence: null }));
  return {
    ...explanationResult({ ...prescription, language, medicines }, workflow, false),
    status: "explaining",
    summary: null,
    safetyLine: null,
  };
}

const isExplainedIn = (prescription: SavedPrescription, language: Language) =>
  prescription.language === language &&
  prescription.explanationSummary !== null &&
  prescription.medicines.every((medicine) => medicine.spokenSentence !== null);

/** Family audio was made from the old words: its links stop working, and it is deleted. */
async function dropFamilyAudio(old: SavedPrescription): Promise<void> {
  const linked = await getServices().database.deleteShareLinks(old.id);
  // Every person's and every language's, not only the current ones.
  await deleteFiles([...linked, ...(await listFiles(`prescriptions/${old.id}/share-`))]);
}

/** The same medicines, explained in `language`. Audio made in another one is dropped. */
async function explainAfresh(
  old: SavedPrescription,
  language: Language,
  { state }: ScanWorkflowRecord,
): Promise<SavedPrescription> {
  const explanation = await explainMedicines(old.medicines, language, state.paper);
  const changed = language !== old.language;
  if (changed) await dropFamilyAudio(old);
  return {
    ...old,
    language,
    status: "ready",
    explanationSummary: explanation.summary,
    safetyLine: SAFETY_LINE_BY_LANGUAGE[language],
    medicines: old.medicines.map((medicine, index) => ({
      ...medicine,
      clipPath: changed ? null : medicine.clipPath,
      spokenSentence: explanation.medicines[index]?.sentence ?? null,
    })),
  };
}

/** Another request saved first: what it left is the answer. */
async function overtakenResult(
  id: string,
  workflow: ScanWorkflowRecord,
  language: Language,
): Promise<ExplanationResult | null> {
  const latest = await getServices().database.findPrescription(id);
  if (!latest) return null;
  return isExplainedIn(latest, language)
    ? explanationResult(latest, workflow, true)
    : pendingResult(latest, workflow, language);
}

/** Writes the explanation while holding the lease, so that only one request does. */
async function explainUnderLease(
  prescription: SavedPrescription,
  workflow: ScanWorkflowRecord,
  language: Language,
): Promise<ExplanationResult | null> {
  const { database } = getServices();
  const { id } = prescription;
  const leaseToken = randomUUID();
  const claimed = await database.claimScanStep(id, leaseToken, LEASE_SECONDS);
  if (!claimed) return pendingResult(prescription, workflow, language);

  let current = prescription;
  const release = () => database.finishScanStep(id, leaseToken, workflow.state, current);
  try {
    // Read again now that nothing else can be writing it.
    current = (await database.findPrescription(id)) ?? current;
    if (isExplainedIn(current, language)) {
      await release();
      return explanationResult(current, workflow, true);
    }
    const updated = await explainAfresh(current, language, workflow);
    const saved = await database.finishScanStep(id, leaseToken, workflow.state, updated);
    if (saved && updated.userId) {
      const derivedTime = buildDoseTimeline(updated.medicines).dailyTimes[0];
      if (derivedTime) {
        const existing = await database.getReminderForScan(id, updated.userId).catch(() => null);
        if (!existing) {
          await database.upsertReminder({
            userId: updated.userId,
            scanId: id,
            timeOfDay: derivedTime,
            timezone: "Asia/Kolkata",
            enabled: true,
          }).catch(() => {});
        }
      }
    }
    return saved ? explanationResult(updated, workflow, false) : await overtakenResult(id, workflow, language);
  } catch (error) {
    await release().catch(() => false);
    throw error;
  }
}

/**
 * Explains a read prescription from its saved medicines, never from the photo.
 * `wanted` changes its language; left out, the language stays.
 */
export async function explainPrescription(
  id: string,
  secret: string | null,
  wanted?: Language,
  userId?: string | null,
): Promise<ExplanationResult | null> {
  const { database } = getServices();
  const prescription = await database.findPrescription(id);
  if (!isAuthorizedPrescription(prescription, secret, userId)) return null;
  if (prescription.status !== "ready" && prescription.status !== "explaining") {
    throw new Error("explanation_not_ready");
  }

  const workflow = await database.findScanWorkflow(id);
  const language = wanted ?? prescription.language;
  // A named language has to wait for the lease: a request for another one may be under way.
  if ((!wanted || !workflow) && isExplainedIn(prescription, language)) {
    return explanationResult(prescription, workflow, true);
  }
  return workflow ? explainUnderLease(prescription, workflow, language) : null;
}
