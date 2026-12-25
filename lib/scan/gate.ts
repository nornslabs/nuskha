import { TEXT } from "@/lib/text";

type JsonRecord = Record<string, unknown>;
export type GateDecision = { accepted: true; notSure: boolean } | { accepted: false; message: string };

function record(value: unknown): JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
}

/** What a refusal calls each kind of paper the gate knows. */
export const DOCUMENT_NAMES = {
  pharmacy_bill: "a pharmacy bill",
  lab_report: "a lab report",
  discharge_summary: "a discharge summary",
  other: "another kind of document",
} as const;

export function gateDecision(results: unknown): GateDecision {
  const result = record(record(results).result);
  const category = typeof result.type === "string" ? result.type : null;
  const classification = typeof result.classification_status === "string" ? result.classification_status : "unknown";
  const confidence = typeof result.confidence === "number" && Number.isFinite(result.confidence)
    ? result.confidence
    : null;
  const reviewRequired = result.review_required === true;

  if (classification === "mixed") return { accepted: false, message: TEXT.scan.mixedDocument };
  if (classification !== "matched") return { accepted: false, message: TEXT.scan.notPrescription };

  if (category !== "prescription") {
    const names: Record<string, string> = DOCUMENT_NAMES;
    return { accepted: false, message: TEXT.scan.wrongDocument(names[category ?? ""] ?? DOCUMENT_NAMES.other) };
  }

  if (confidence !== null && confidence < 0.5) {
    return { accepted: false, message: TEXT.scan.notSureEnough };
  }

  return {
    accepted: true,
    notSure: reviewRequired || confidence === null || confidence < 0.75,
  };
}
