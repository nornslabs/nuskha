import { randomBytes, randomUUID } from "node:crypto";
import classifyConfig from "@/config/classify-categories.json";
import extractionSchema from "@/config/extract-schema.json";
import type { SarvamAIClient } from "sarvamai";
import { hashSecret, secretMatches } from "@/lib/access";
import { errorCode } from "@/lib/errors";
import type { Language, Medicine, Prescription, SavedPrescription } from "@/lib/records";
import { getServices } from "@/lib/services";
import { jobResults, jobStatus, SarvamBusyError, SarvamError, startGate, startRead } from "@/lib/sarvam/calls";
import { TEXT } from "@/lib/text";
import { SAFETY_LINE_BY_LANGUAGE } from "@/lib/explain/copy";
import { gateDecision } from "./gate";
import { prepareDocument, ScanInputError } from "./document";
import { medicinesFromExtraction } from "./medicine";
import { paperFromExtraction } from "./paper";
import type { ScanResult, ScanWorkflowState } from "./types";

const LEASE_SECONDS = 90;
const PHOTO_RETENTION_MS = 24 * 60 * 60 * 1_000;
const TERMINAL_PROVIDER_STATES = new Set(["completed", "partially_completed", "failed", "rejected", "cancelled"]);
type ClassifyConfig = NonNullable<Parameters<SarvamAIClient["docAi"]["classify"]>[0]["request"]["config"]>;

export class ScanRequestError extends Error {
  constructor(readonly code: "file_required" | "bad_language" | "bad_person" | "invalid_confirmation" | "retry_not_available") {
    super(code);
    this.name = "ScanRequestError";
  }
}

type ScanPerson = "Mom" | "Dad" | "Me" | "Other";
const LANGUAGES = new Set<Language>([
  "en-IN", "hi-IN", "bn-IN", "mr-IN", "ta-IN", "te-IN", "kn-IN", "gu-IN", "pa-IN", "ml-IN", "od-IN",
]);
const PEOPLE = new Set<ScanPerson>(["Mom", "Dad", "Me", "Other"]);

function emptyMedicine(): Medicine[] {
  return [];
}

function resultFor(prescription: SavedPrescription, state: ScanWorkflowState, timedOut = false): ScanResult {
  return {
    id: prescription.id,
    conversationId: prescription.conversationId ?? null,
    status: prescription.status,
    notSurePrescription: prescription.notSurePrescription,
    firstPageOnly: state.firstPageOnly,
    partial: state.partial,
    summary: prescription.summary,
    medicines: prescription.medicines,
    timedOut,
  };
}

function isTerminal(status: Prescription["status"]): boolean {
  return status === "ready" || status === "rejected" || status === "failed";
}

function timedOut(prescription: SavedPrescription, state: ScanWorkflowState): boolean {
  return !isTerminal(prescription.status) && Date.now() - Date.parse(state.lastProgressAt) >= 60_000;
}

function statusResult(prescription: SavedPrescription, state: ScanWorkflowState): ScanResult {
  return resultFor(prescription, state, timedOut(prescription, state));
}

function fileName(contentType: string, firstPageOnly: boolean): string {
  if (contentType === "application/pdf") return firstPageOnly ? "prescription-page-1.pdf" : "prescription.pdf";
  return "prescription.jpg";
}

export async function createScan(input: {
  file: File;
  language?: string | null;
  person?: string | null;
  conversationId?: string | null;
  userId?: string | null;
  sessionId?: string | null;
}): Promise<ScanResult> {
  const language = input.language || "en-IN";
  if (!LANGUAGES.has(language as Language)) throw new ScanRequestError("bad_language");
  const person = input.person || null;
  if (person && !PEOPLE.has(person as ScanPerson)) throw new ScanRequestError("bad_person");

  const prepared = await prepareDocument(input.file);
  const id = randomUUID();
  const secret = randomBytes(32).toString("base64url");
  const photoPath = `prescriptions/${id}/${prepared.contentType === "application/pdf" ? "source.pdf" : "photo.jpg"}`;
  const services = getServices();
  const requestedConvId = input.conversationId?.trim() || null;
  const userId = input.userId?.trim() || null;
  let conversationId: string | undefined;
  try {
    const existingConv = requestedConvId ? await services.database.findConversation(requestedConvId) : null;
    const ownedExistingConv =
      existingConv && (!userId || !existingConv.userId || existingConv.userId === userId) ? existingConv : null;
    const targetConvId = existingConv && !ownedExistingConv ? undefined : (requestedConvId ?? undefined);
    const conversation = ownedExistingConv ?? (await services.database.createConversation(
      targetConvId,
      userId ?? undefined,
      input.sessionId ?? undefined,
    ));
    conversationId = conversation.id;
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? (error as { code: string | number }).code : null;
    if (code !== "42P01" && code !== "42703" && code !== "PGRST204" && code !== "PGRST205" && code !== 404) {
      throw error;
    }
  }
  const prescription: Prescription = {
    id,
    ...(conversationId ? { conversationId } : {}),
    ...(userId ? { userId } : {}),
    createdAt: new Date().toISOString(),
    secretHash: hashSecret(secret),
    person: person as ScanPerson | null,
    language: language as Language,
    status: "uploaded",
    medicines: emptyMedicine(),
    summary: null,
    explanationSummary: null,
    safetyLine: SAFETY_LINE_BY_LANGUAGE[language as Language],
    notSurePrescription: false,
    photoPath,
  };
  const state: ScanWorkflowState = {
    firstPageOnly: prepared.firstPageOnly,
    gateJobId: null,
    readJobId: null,
    gateRequestKey: randomUUID(),
    readRequestKey: randomUUID(),
    confirmedReadAnyway: false,
    partial: false,
    lastProgressAt: new Date().toISOString(),
  };

  await services.storage.save(photoPath, prepared.data, prepared.contentType, { ttlDays: 1 });
  try {
    await services.database.savePrescription(prescription);
    await services.database.createScanWorkflow({ prescriptionId: id, state });
  } catch (error) {
    await services.storage.delete(photoPath).catch((cleanupError: unknown) => {
      console.error(`scan: upload cleanup failed (${errorCode(cleanupError)})`);
    });
    await services.database.deletePrescription(id).catch(() => {});
    throw error;
  }

  return { ...resultFor({ ...prescription, messages: [] }, state), secret };
}

async function loadAuthorizedScan(id: string, secret: string | null, userId?: string | null) {
  const services = getServices();
  const prescription = await services.database.findPrescription(id);
  if (!prescription || !secret || !secretMatches(secret, prescription.secretHash)) return null;
  if (prescription.userId && userId && prescription.userId !== userId) return null;
  const workflow = await services.database.findScanWorkflow(id);
  return workflow ? { services, prescription, state: workflow.state } : null;
}

async function getFile(services: ReturnType<typeof getServices>, prescription: SavedPrescription) {
  if (!prescription.photoPath) throw new Error("scan_file_missing");
  const stored = await services.storage.read(prescription.photoPath);
  if (!stored) throw new Error("scan_file_missing");
  const data = new Uint8Array(await new Response(stored.body).arrayBuffer());
  return { data, filename: fileName(stored.contentType, stored.contentType === "application/pdf"), contentType: stored.contentType };
}

async function deletePhotoIfPossible(
  services: ReturnType<typeof getServices>,
  prescription: SavedPrescription,
): Promise<SavedPrescription> {
  if (!prescription.photoPath) return prescription;
  try {
    await services.storage.delete(prescription.photoPath);
    return { ...prescription, photoPath: null };
  } catch (error) {
    console.error(`scan: photo cleanup failed (${errorCode(error)})`);
    return prescription;
  }
}

async function saveStep(
  services: ReturnType<typeof getServices>,
  id: string,
  leaseToken: string,
  state: ScanWorkflowState,
  prescription: SavedPrescription,
): Promise<SavedPrescription> {
  const saved = await services.database.finishScanStep(id, leaseToken, state, prescription);
  if (saved) return prescription;
  const latest = await services.database.findPrescription(id);
  return latest ?? prescription;
}

async function finishFailure(
  scan: Awaited<ReturnType<typeof loadAuthorizedScan>> & {},
  leaseToken: string,
): Promise<ScanResult> {
  if (!scan) throw new Error("scan_not_found");
  const cleaned = await deletePhotoIfPossible(scan.services, scan.prescription);
  const failed: SavedPrescription = {
    ...cleaned,
    status: "failed",
    summary: TEXT.scan.readFailed,
  };
  const saved = await saveStep(scan.services, scan.prescription.id, leaseToken, scan.state, failed);
  return statusResult(saved, scan.state);
}

function terminalSummary(state: ScanWorkflowState, partial: boolean, medicines: Medicine[]): string | null {
  const notes: string[] = [];
  if (state.firstPageOnly) notes.push(TEXT.scan.firstPageOnly);
  if (partial) notes.push(TEXT.scan.partialRead);
  if (medicines.length === 0) notes.push(TEXT.scan.noMedicines);
  return notes.length ? notes.join(" ") : null;
}

async function startGateStep(
  scan: NonNullable<Awaited<ReturnType<typeof loadAuthorizedScan>>>,
  leaseToken: string,
): Promise<ScanResult> {
  const { services, prescription, state } = scan;
  if (state.gateJobId) {
    const updated = { ...prescription, status: "checking" as const };
    return statusResult(await saveStep(services, prescription.id, leaseToken, state, updated), state);
  }

  const file = await getFile(services, prescription);
  const job = await startGate({
    file: [{ ...file, filename: file.filename }],
    request: {
      config: classifyConfig as unknown as ClassifyConfig,
      max_pages: 1,
      language: prescription.language,
    },
  }, state.gateRequestKey);
  const nextState = { ...state, gateJobId: job.job_id, lastProgressAt: new Date().toISOString() };
  const updated = { ...prescription, status: "checking" as const };
  return statusResult(await saveStep(services, prescription.id, leaseToken, nextState, updated), nextState);
}

async function pollGateStep(
  scan: NonNullable<Awaited<ReturnType<typeof loadAuthorizedScan>>>,
  leaseToken: string,
): Promise<ScanResult> {
  const { services, prescription, state } = scan;
  if (!state.gateJobId) return finishFailure(scan, leaseToken);
  const status = await jobStatus(state.gateJobId);
  if (!TERMINAL_PROVIDER_STATES.has(status.status)) {
    return statusResult(await saveStep(services, prescription.id, leaseToken, state, prescription), state);
  }
  if (status.status !== "completed" && status.status !== "partially_completed") {
    return finishFailure(scan, leaseToken);
  }

  const results = await jobResults(state.gateJobId);
  const decision = gateDecision(results);
  if (!decision.accepted) {
    const rejected: SavedPrescription = {
      ...prescription,
      status: "rejected",
      summary: [state.firstPageOnly ? TEXT.scan.firstPageOnly : null, decision.message].filter(Boolean).join(" "),
    };
    return statusResult(await saveStep(services, prescription.id, leaseToken, state, rejected), state);
  }

  const nextState = {
    ...state,
    partial: status.status === "partially_completed",
    lastProgressAt: new Date().toISOString(),
  };
  const reading: SavedPrescription = {
    ...prescription,
    status: "reading",
    notSurePrescription: prescription.notSurePrescription || decision.notSure,
    summary: state.firstPageOnly ? TEXT.scan.firstPageOnly : null,
  };
  return statusResult(await saveStep(services, prescription.id, leaseToken, nextState, reading), nextState);
}

async function startReadStep(
  scan: NonNullable<Awaited<ReturnType<typeof loadAuthorizedScan>>>,
  leaseToken: string,
): Promise<ScanResult> {
  const { services, prescription, state } = scan;
  const file = await getFile(services, prescription);
  const job = await startRead({
    file: [file],
    schema: JSON.stringify(extractionSchema),
    language: prescription.language,
    mode: "basic",
    auto_orient: true,
  }, state.readRequestKey);
  const nextState = { ...state, readJobId: job.job_id, lastProgressAt: new Date().toISOString() };
  return statusResult(await saveStep(services, prescription.id, leaseToken, nextState, prescription), nextState);
}

async function pollReadStep(
  scan: NonNullable<Awaited<ReturnType<typeof loadAuthorizedScan>>>,
  leaseToken: string,
): Promise<ScanResult> {
  const { services, prescription, state } = scan;
  if (!state.readJobId) return startReadStep(scan, leaseToken);

  const status = await jobStatus(state.readJobId);
  if (!TERMINAL_PROVIDER_STATES.has(status.status)) {
    return statusResult(await saveStep(services, prescription.id, leaseToken, state, prescription), state);
  }
  if (status.status !== "completed" && status.status !== "partially_completed") {
    return finishFailure(scan, leaseToken);
  }

  const extraction = await jobResults(state.readJobId);
  const medicines = medicinesFromExtraction(extraction);
  const partial = state.partial || status.status === "partially_completed";
  const cleaned = await deletePhotoIfPossible(services, prescription);
  const ready: SavedPrescription = {
    ...cleaned,
    status: "ready",
    medicines,
    summary: terminalSummary(state, partial, medicines),
  };
  const nextState = { ...state, partial, paper: paperFromExtraction(extraction) };
  return statusResult(await saveStep(services, prescription.id, leaseToken, nextState, ready), nextState);
}

export async function pollScan(id: string, secret: string | null, userId?: string | null): Promise<ScanResult | null> {
  const scan = await loadAuthorizedScan(id, secret, userId);
  if (!scan) return null;
  if (isTerminal(scan.prescription.status)) {
    const rejectionExpired = Date.now() - Date.parse(scan.prescription.createdAt) >= PHOTO_RETENTION_MS;
    const cleaned = scan.prescription.status === "rejected" && !rejectionExpired
      ? scan.prescription
      : await deletePhotoIfPossible(scan.services, scan.prescription);
    if (cleaned.photoPath !== scan.prescription.photoPath) {
      await scan.services.database.savePrescription(cleaned);
    }
    const turns = await scan.services.database.listScanTurns(cleaned.id);
    const explanation =
      cleaned.status === "ready" && cleaned.explanationSummary !== null
        ? {
            language: cleaned.language,
            summary: cleaned.explanationSummary,
            safetyLine: cleaned.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[cleaned.language],
            medicines: cleaned.medicines,
            notSurePrescription: cleaned.notSurePrescription,
            partial: scan.state.partial,
          }
        : undefined;
    return {
      ...statusResult(cleaned, scan.state),
      turns,
      ...(explanation ? { explanation } : {}),
    };
  }

  const leaseToken = randomUUID();
  const claimed = await scan.services.database.claimScanStep(id, leaseToken, LEASE_SECONDS);
  if (!claimed) return statusResult(scan.prescription, scan.state);

  try {
    if (scan.prescription.status === "uploaded") return await startGateStep(scan, leaseToken);
    if (scan.prescription.status === "checking") return await pollGateStep(scan, leaseToken);
    if (scan.prescription.status === "reading") {
      return scan.state.readJobId ? await pollReadStep(scan, leaseToken) : await startReadStep(scan, leaseToken);
    }
    return await finishFailure(scan, leaseToken);
  } catch (error) {
    const safeError = error instanceof SarvamError
      ? error.code
      : error instanceof SarvamBusyError ? "rate_limited" : errorCode(error);
    console.error(`scan: step failed (${safeError})`);
    return await finishFailure(scan, leaseToken);
  }
}

export async function authorizeScan(id: string, secret: string | null): Promise<ScanResult | null> {
  const scan = await loadAuthorizedScan(id, secret);
  return scan ? statusResult(scan.prescription, scan.state) : null;
}

export async function confirmReadAnyway(id: string, secret: string | null, confirmed: boolean, userId?: string | null): Promise<ScanResult | null> {
  const scan = await loadAuthorizedScan(id, secret, userId);
  if (!scan) return null;
  if (
    !confirmed || scan.prescription.status !== "rejected" ||
    Date.now() - Date.parse(scan.prescription.createdAt) >= PHOTO_RETENTION_MS
  ) throw new ScanRequestError("invalid_confirmation");

  const leaseToken = randomUUID();
  const claimed = await scan.services.database.claimScanStep(id, leaseToken, LEASE_SECONDS);
  if (!claimed) return statusResult(scan.prescription, scan.state);

  const state: ScanWorkflowState = {
    ...scan.state,
    confirmedReadAnyway: true,
    lastProgressAt: new Date().toISOString(),
  };
  const reading: SavedPrescription = {
    ...scan.prescription,
    status: "reading",
    notSurePrescription: true,
    summary: state.firstPageOnly ? TEXT.scan.firstPageOnly : null,
  };
  const saved = await saveStep(scan.services, id, leaseToken, state, reading);
  return statusResult(saved, state);
}

export async function retryTimedOutScan(id: string, secret: string | null, userId?: string | null): Promise<ScanResult | null> {
  const scan = await loadAuthorizedScan(id, secret, userId);
  if (!scan) return null;
  if (isTerminal(scan.prescription.status) || !timedOut(scan.prescription, scan.state)) {
    throw new ScanRequestError("retry_not_available");
  }

  const leaseToken = randomUUID();
  const claimed = await scan.services.database.claimScanStep(id, leaseToken, LEASE_SECONDS);
  if (!claimed) return statusResult(scan.prescription, scan.state);

  const now = new Date().toISOString();
  const state: ScanWorkflowState = scan.prescription.status === "reading"
    ? { ...scan.state, readJobId: null, readRequestKey: randomUUID(), lastProgressAt: now }
    : {
        ...scan.state,
        gateJobId: null,
        gateRequestKey: randomUUID(),
        partial: false,
        lastProgressAt: now,
      };
  const prescription: SavedPrescription = scan.prescription.status === "reading"
    ? scan.prescription
    : { ...scan.prescription, status: "uploaded" };
  const saved = await saveStep(scan.services, id, leaseToken, state, prescription);
  return statusResult(saved, state);
}

export function inputErrorStatus(error: unknown): number {
  if (error instanceof ScanInputError) return error.code === "file_too_large" ? 413 : 400;
  if (error instanceof ScanRequestError) return 400;
  if (error instanceof SarvamBusyError) return 429;
  if (error instanceof SarvamError) return error.status === 429 ? 429 : 503;
  return 503;
}
