import { randomUUID } from "node:crypto";
import { secretMatches } from "@/lib/access";
import type { Language, Prescription, SavedPrescription } from "@/lib/records";
import { getServices } from "@/lib/services";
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
  cached: boolean;
};

function explanationResult(prescription: SavedPrescription, cached: boolean): ExplanationResult {
  return {
    id: prescription.id,
    status: prescription.explanationSummary ? "ready" : "explaining",
    language: prescription.language,
    summary: prescription.explanationSummary,
    safetyLine: prescription.safetyLine,
    medicines: prescription.medicines,
    cached,
  };
}

export async function explainPrescription(id: string, secret: string | null): Promise<ExplanationResult | null> {
  const services = getServices();
  const prescription = await services.database.findPrescription(id);
  if (!prescription || !secret || !secretMatches(secret, prescription.secretHash)) return null;
  if (prescription.status !== "ready" && prescription.status !== "explaining") {
    throw new Error("explanation_not_ready");
  }

  if (
    prescription.explanationSummary !== null &&
    prescription.medicines.every((medicine) => medicine.spokenSentence !== null)
  ) return explanationResult(prescription, true);

  const workflow = await services.database.findScanWorkflow(id);
  if (!workflow) return null;
  const leaseToken = randomUUID();
  const claimed = await services.database.claimScanStep(id, leaseToken, LEASE_SECONDS);
  if (!claimed) return explanationResult(prescription, false);

  try {
    const language = prescription.language as Language;
    const explanation = await explainMedicines(prescription.medicines, language);
    const updated: SavedPrescription = {
      ...prescription,
      status: "ready",
      explanationSummary: explanation.summary,
      safetyLine: SAFETY_LINE_BY_LANGUAGE[language],
      medicines: prescription.medicines.map((medicine, index) => ({
        ...medicine,
        spokenSentence: explanation.medicines[index]?.sentence ?? null,
      })),
    };
    const saved = await services.database.finishScanStep(id, leaseToken, workflow.state, updated);
    if (!saved) {
      const latest = await services.database.findPrescription(id);
      return latest ? explanationResult(latest, latest.explanationSummary !== null) : null;
    }
    return explanationResult(updated, false);
  } catch (error) {
    await services.database.finishScanStep(id, leaseToken, workflow.state, prescription).catch(() => false);
    throw error;
  }
}
