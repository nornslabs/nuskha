import { randomBytes, randomUUID } from "node:crypto";
import type { ScanPageRecord } from "@/lib/scan/types";
import type { Medicine, Message, Prescription, ShareLink } from "@/lib/records";

export function aMedicine(name: string): Medicine {
  return {
    name: { value: name, state: "ok" },
    genericName: { value: null, state: "missing" },
    strength: { value: "40 mg", state: "ok" },
    form: { value: "tablet", state: "ok" },
    dose: { value: "1", state: "check" },
    frequency: { value: "1-0-1", state: "ok" },
    timesPerDay: { value: 2, state: "ok" },
    boxes: { value: [0.5, 0, 0.5], state: "ok" },
    whenNeeded: { value: false, state: "ok" },
    foodTiming: { value: "after", state: "ok" },
    days: { value: 30, state: "ok" },
    otherInstructions: { value: null, state: "missing" },
    originalLine: { value: `${name} 1-0-1 PC x 30 days`, state: "ok" },
    spokenSentence: null,
    clipPath: null,
    conflict: false,
    pageIndex: null,
  };
}

export function aPrescription(changes: Partial<Prescription> = {}): Prescription {
  return {
    id: randomUUID(),
    createdAt: "2026-12-25T10:30:00.000Z",
    secretHash: "hash-of-the-device-secret",
    person: "Mom",
    language: "hi-IN",
    status: "ready",
    medicines: [],
    summary: "Two medicines.",
    explanationSummary: null,
    safetyLine: "This explains what your prescription says.",
    notSurePrescription: false,
    docType: null,
    photoPath: null,
    ...changes,
  };
}

export function aMessage(changes: Partial<Message> = {}): Message {
  return {
    sender: "patient",
    text: "Before food?",
    spoken: false,
    grounded: false,
    originalLine: null,
    clipPath: null,
    ...changes,
  };
}

export function aShareLink(prescriptionId: string): ShareLink {
  return {
    token: randomBytes(16).toString("base64url"),
    prescriptionId,
    audioPath: `prescriptions/${prescriptionId}/share.m4a`,
    expiresAt: "2026-12-27T10:30:00.000Z",
  };
}

/** As an upload leaves a page once it has been read. */
export function aPage(scanId: string, pageIndex: number, createdAt: string): ScanPageRecord {
  return {
    id: randomUUID(),
    scanId,
    pageIndex,
    imageUrl: `prescriptions/${scanId}/pages/${pageIndex}.jpg`,
    imageHash: `hash-${scanId}-${pageIndex}`,
    docType: "Prescription",
    classifyConfidence: 0.9,
    classificationStatus: "matched",
    status: "extracted",
    extracted: null,
    annotations: null,
    error: null,
    createdAt,
  };
}
