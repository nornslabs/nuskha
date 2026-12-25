import { randomUUID } from "node:crypto";
import { secretMatches } from "@/lib/access";
import type { Language, Prescription, SavedPrescription } from "@/lib/records";
import type { ScanWorkflowRecord } from "@/lib/scan/types";
import { getServices } from "@/lib/services";
import { shareCachePaths } from "@/lib/share/cache-paths";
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
  const { database, storage } = getServices();
  const linked = await database.deleteShareLinks(old.id);
  const paths = [...new Set([...linked, ...shareCachePaths(old)])];
  await Promise.all(paths.map((path) => storage.delete(path).catch(() => {})));
}

/**
 * Explains a read prescription from its saved medicines, never from the photo.
 * `wanted` changes its language; left out, the language stays.
 */
export async function explainPrescription(
  id: string,
  secret: string | null,
  wanted?: Language,
): Promise<ExplanationResult | null> {
  const services = getServices();
  const prescription = await services.database.findPrescription(id);
  if (!prescription || !secret || !secretMatches(secret, prescription.secretHash)) return null;
  if (prescription.status !== "ready" && prescription.status !== "explaining") {
    throw new Error("explanation_not_ready");
  }

  const workflow = await services.database.findScanWorkflow(id);
  const language = wanted ?? prescription.language;
  // A named language has to wait for the lease: a request for another one may be under way.
  if ((!wanted || !workflow) && isExplainedIn(prescription, language)) {
    return explanationResult(prescription, workflow, true);
  }

  if (!workflow) return null;
  const leaseToken = randomUUID();
  const claimed = await services.database.claimScanStep(id, leaseToken, LEASE_SECONDS);
  if (!claimed) return pendingResult(prescription, workflow, language);

  let current = prescription;
  const release = () => services.database.finishScanStep(id, leaseToken, workflow.state, current);
  try {
    // Read again now that nothing else can be writing it.
    current = (await services.database.findPrescription(id)) ?? current;
    if (isExplainedIn(current, language)) {
      await release();
      return explanationResult(current, workflow, true);
    }
    const explanation = await explainMedicines(current.medicines, language);
    const changed = language !== current.language;
    const updated: SavedPrescription = {
      ...current,
      language,
      status: "ready",
      explanationSummary: explanation.summary,
      safetyLine: SAFETY_LINE_BY_LANGUAGE[language],
      medicines: current.medicines.map((medicine, index) => ({
        ...medicine,
        clipPath: changed ? null : medicine.clipPath,
        spokenSentence: explanation.medicines[index]?.sentence ?? null,
      })),
    };
    if (changed) await dropFamilyAudio(current);
    const saved = await services.database.finishScanStep(id, leaseToken, workflow.state, updated);
    if (!saved) {
      const latest = await services.database.findPrescription(id);
      if (!latest) return null;
      return isExplainedIn(latest, language)
        ? explanationResult(latest, workflow, true)
        : pendingResult(latest, workflow, language);
    }
    return explanationResult(updated, workflow, false);
  } catch (error) {
    await release().catch(() => false);
    throw error;
  }
}
