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

export type PageClassification = {
  accepted: boolean;
  notSure: boolean;
  docType: string | null;
  confidence: number | null;
  classificationStatus: string;
  skipReason: string | null;
  rejectMessage: string;
};

export function classifyPageResult(results: unknown, pageIndex: number): PageClassification {
  const result = record(record(results).result);
  const category = typeof result.type === "string" ? result.type : null;
  const classificationStatus = typeof result.classification_status === "string" ? result.classification_status : "unknown";
  const confidence = typeof result.confidence === "number" && Number.isFinite(result.confidence)
    ? result.confidence
    : null;
  const reviewRequired = result.review_required === true;
  const pageNumber = pageIndex + 1;
  const names: Record<string, string> = DOCUMENT_NAMES;

  if (classificationStatus === "mixed") {
    return {
      accepted: false,
      notSure: false,
      docType: "Mixed",
      confidence,
      classificationStatus,
      skipReason: TEXT.scan.pageMixedSkipped,
      rejectMessage: TEXT.scan.mixedDocument,
    };
  }
  if (classificationStatus !== "matched") {
    return {
      accepted: false,
      notSure: false,
      docType: category ? (names[category] ?? "Other") : "Other",
      confidence,
      classificationStatus,
      skipReason: TEXT.scan.pageUnknownSkipped(pageNumber),
      rejectMessage: TEXT.scan.notPrescription,
    };
  }
  if (category !== "prescription") {
    const label = names[category ?? ""] ?? DOCUMENT_NAMES.other;
    return {
      accepted: false,
      notSure: false,
      docType: label,
      confidence,
      classificationStatus,
      skipReason: TEXT.scan.pageSkipped(pageNumber, label),
      rejectMessage: TEXT.scan.wrongDocument(label),
    };
  }
  if (confidence !== null && confidence < 0.5) {
    return {
      accepted: false,
      notSure: false,
      docType: "Prescription",
      confidence,
      classificationStatus,
      skipReason: TEXT.scan.pageUnknownSkipped(pageNumber),
      rejectMessage: TEXT.scan.notSureEnough,
    };
  }
  return {
    accepted: true,
    notSure: reviewRequired || confidence === null || confidence < 0.75,
    docType: "Prescription",
    confidence,
    classificationStatus,
    skipReason: null,
    rejectMessage: "",
  };
}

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
