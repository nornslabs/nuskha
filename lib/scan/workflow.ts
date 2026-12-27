import { createHash, randomBytes, randomUUID } from "node:crypto";
import classifyConfig from "@/config/classify-categories.json";
import extractionSchema from "@/config/extract-schema.json";
import type { SarvamAIClient } from "sarvamai";
import { hashSecret, secretMatches } from "@/lib/access";
import { errorCode } from "@/lib/errors";
import type { Language, Medicine, Prescription, SavedPrescription } from "@/lib/records";
import { isPastRetention, isPhotoGone } from "@/lib/retention/limits";
import { getServices } from "@/lib/services";
import { jobResults, jobStatus, identifyLanguage, SarvamBusyError, SarvamError, startGate, startRead } from "@/lib/sarvam/calls";
import { TEXT } from "@/lib/text";
import { SAFETY_LINE_BY_LANGUAGE } from "@/lib/explain/copy";
import { classifyPageResult, gateDecision } from "./gate";
import { detectScriptLanguage } from "./detect-language";
import { prepareDocument, ScanInputError } from "./document";
import { medicinesFromExtraction } from "./medicine";
import { mergePageMedicines, mergePagePapers, type PageMedicines } from "./merge";
import { paperFromExtraction } from "./paper";
import type { PreparedDocument, ScanPageRecord, ScanPageSummary, ScanResult, ScanWorkflowState } from "./types";

const LEASE_SECONDS = 90;
const MAX_PAGES = 5;
const MAX_PARALLEL_CLASSIFY = 3;
const TERMINAL_PROVIDER_STATES = new Set(["completed", "partially_completed", "failed", "rejected", "cancelled"]);
type ClassifyConfig = NonNullable<Parameters<SarvamAIClient["docAi"]["classify"]>[0]["request"]["config"]>;

export class ScanRequestError extends Error {
  constructor(
    readonly code:
      | "file_required"
      | "too_many_pages"
      | "bad_language"
      | "bad_person"
      | "invalid_confirmation"
      | "retry_not_available",
  ) {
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

function sha256Hex(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

function toPageSummaries(pages: ScanPageRecord[]): ScanPageSummary[] {
  return pages.map((page) => ({
    page_index: page.pageIndex,
    status: page.status,
    doc_type: page.docType,
    error: page.error,
    ...(page.error === TEXT.scan.pageUncertainBanner ? { not_sure: true } : {}),
    ...(isPhotoGone(page) ? { photo_deleted: true } : {}),
  }));
}

function resultFor(
  prescription: SavedPrescription,
  state: ScanWorkflowState,
  timedOut = false,
  pages?: ScanPageRecord[],
): ScanResult {
  return {
    id: prescription.id,
    scan_id: prescription.id,
    conversationId: prescription.conversationId ?? null,
    language: prescription.language,
    status: prescription.status,
    notSurePrescription: prescription.notSurePrescription,
    firstPageOnly: state.firstPageOnly,
    partial: state.partial,
    summary: prescription.summary,
    medicines: prescription.medicines,
    timedOut,
    ...(pages && pages.length > 0 ? { pages: toPageSummaries(pages) } : {}),
  };
}

function isTerminal(status: Prescription["status"]): boolean {
  return status === "ready" || status === "rejected" || status === "failed";
}

function timedOut(prescription: SavedPrescription, state: ScanWorkflowState): boolean {
  return !isTerminal(prescription.status) && Date.now() - Date.parse(state.lastProgressAt) >= 60_000;
}

function statusResult(
  prescription: SavedPrescription,
  state: ScanWorkflowState,
  pages?: ScanPageRecord[],
): ScanResult {
  return resultFor(prescription, state, timedOut(prescription, state), pages);
}

function fileName(contentType: string, firstPageOnly: boolean): string {
  if (contentType === "application/pdf") return firstPageOnly ? "prescription-page-1.pdf" : "prescription.pdf";
  return "prescription.jpg";
}

function pageStoragePath(id: string, pageIndex: number, contentType: string, singleLegacy: boolean): string {
  const ext = contentType === "application/pdf" ? "pdf" : "jpg";
  if (singleLegacy && pageIndex === 0) {
    return `prescriptions/${id}/${contentType === "application/pdf" ? "source.pdf" : "photo.jpg"}`;
  }
  return `prescriptions/${id}/pages/${pageIndex}.${ext}`;
}

const userUploadTail = new Map<string, Promise<unknown>>();

async function withUserUploadLock<T>(userId: string | null, fn: () => Promise<T>): Promise<T> {
  if (!userId) return fn();
  const prev = userUploadTail.get(userId) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.catch(() => {}).then(() => gate);
  userUploadTail.set(userId, tail);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (userUploadTail.get(userId) === tail) userUploadTail.delete(userId);
  }
}

export async function createScan(input: {
  file?: File;
  files?: File[];
  language?: string | null;
  person?: string | null;
  conversationId?: string | null;
  userId?: string | null;
  sessionId?: string | null;
}): Promise<ScanResult> {
  // Before the files are stored, so that "delete everything" asked for meanwhile covers it.
  const startedAt = new Date();
  const language = input.language || "en-IN";
  if (!LANGUAGES.has(language as Language)) throw new ScanRequestError("bad_language");
  const person = input.person || null;
  if (person && !PEOPLE.has(person as ScanPerson)) throw new ScanRequestError("bad_person");

  const rawFiles = input.files && input.files.length > 0
    ? input.files
    : input.file ? [input.file] : [];
  if (rawFiles.length === 0) throw new ScanRequestError("file_required");
  if (rawFiles.length > MAX_PAGES) throw new ScanRequestError("too_many_pages");

  const preparedList: Array<{ prepared: PreparedDocument; hash: string }> = [];
  const seenHashes = new Set<string>();
  let duplicatesRemoved = 0;

  for (const rawFile of rawFiles) {
    const prepared = await prepareDocument(rawFile);
    const hash = sha256Hex(prepared.data);
    if (seenHashes.has(hash)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenHashes.add(hash);
    preparedList.push({ prepared, hash });
  }

  const services = getServices();
  const userId = input.userId?.trim() || null;

  return withUserUploadLock(userId, async () => {
  if (userId) {
    const existing = await services.database.findUserScanByImageHash(
      userId,
      preparedList.map((item) => item.hash),
    );
    if (existing) {
      const pages = await services.database.listScanPages(existing.id);
      return {
        id: existing.id,
        createdAt: existing.createdAt,
        scan_id: existing.id,
        conversationId: existing.conversationId ?? null,
        status: existing.status,
        notSurePrescription: existing.notSurePrescription,
        firstPageOnly: false,
        partial: false,
        summary: existing.summary,
        medicines: existing.medicines,
        timedOut: false,
        duplicate: true,
        duplicates_removed: duplicatesRemoved,
        ...(pages.length > 0 ? { pages: toPageSummaries(pages) } : {}),
      };
    }
  }

  const id = randomUUID();
  const secret = randomBytes(32).toString("base64url");
  const isSingleLegacy = !input.files && preparedList.length === 1;
  const multiPage = !isSingleLegacy;
  const firstPageOnly = preparedList.some((item) => item.prepared.firstPageOnly);
  const primaryPath = pageStoragePath(id, 0, preparedList[0].prepared.contentType, isSingleLegacy);

  const requestedConvId = input.conversationId?.trim() || null;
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

  const now = startedAt.toISOString();
  const prescription: Prescription = {
    id,
    ...(conversationId ? { conversationId } : {}),
    ...(userId ? { userId } : {}),
    createdAt: now,
    secretHash: hashSecret(secret),
    person: person as ScanPerson | null,
    language: language as Language,
    status: "uploaded",
    medicines: emptyMedicine(),
    summary: null,
    explanationSummary: null,
    safetyLine: SAFETY_LINE_BY_LANGUAGE[language as Language],
    notSurePrescription: false,
    docType: null,
    photoPath: primaryPath,
  };
  const state: ScanWorkflowState = {
    firstPageOnly,
    gateJobId: null,
    readJobId: null,
    gateRequestKey: randomUUID(),
    readRequestKey: randomUUID(),
    confirmedReadAnyway: false,
    partial: false,
    lastProgressAt: now,
    ...(multiPage ? { multiPage: true, pageGateJobs: {}, pageReadJobs: {}, currentReadPageIndex: null } : {}),
  };

  const savedPaths: string[] = [];
  const pageRecords: ScanPageRecord[] = [];
  try {
    for (let index = 0; index < preparedList.length; index += 1) {
      const { prepared, hash } = preparedList[index];
      const path = pageStoragePath(id, index, prepared.contentType, isSingleLegacy);
      await services.storage.save(path, prepared.data, prepared.contentType, { ttlDays: 1 });
      savedPaths.push(path);
      pageRecords.push({
        id: randomUUID(),
        scanId: id,
        pageIndex: index,
        imageUrl: path,
        imageHash: hash,
        docType: null,
        classifyConfidence: null,
        classificationStatus: null,
        status: "queued",
        extracted: null,
        annotations: null,
        error: null,
        createdAt: now,
      });
    }
    await services.database.savePrescription(prescription);
    await services.database.createScanWorkflow({ prescriptionId: id, state });
    await services.database.createScanPages(pageRecords);
    const deletedUpTo = userId ? await services.database.deletedEverythingUpTo(userId) : null;
    if (deletedUpTo && deletedUpTo >= startedAt) {
      throw Object.assign(new Error("deleted while uploading"), { code: "deleted_while_uploading" });
    }
  } catch (error) {
    await Promise.all(
      savedPaths.map((path) =>
        services.storage.delete(path).catch((cleanupError: unknown) => {
          console.error(`scan: upload cleanup failed (${errorCode(cleanupError)})`);
        }),
      ),
    );
    await services.database.deletePrescription(id).catch(() => {});
    throw error;
  }

  return {
    ...resultFor({ ...prescription, messages: [] }, state, false, pageRecords),
    secret,
    duplicate: false,
    duplicates_removed: duplicatesRemoved,
  };
  });
}

async function loadAuthorizedScan(id: string, secret: string | null, userId?: string | null) {
  const services = getServices();
  const prescription = await services.database.findPrescription(id);
  if (!prescription || !secret || !secretMatches(secret, prescription.secretHash)) return null;
  if (prescription.userId && userId && prescription.userId !== userId) return null;
  const workflow = await services.database.findScanWorkflow(id);
  return workflow ? { services, prescription, state: workflow.state } : null;
}

async function getFileAtPath(services: ReturnType<typeof getServices>, path: string | null) {
  if (!path) throw new Error("scan_file_missing");
  const stored = await services.storage.read(path);
  if (!stored) throw new Error("scan_file_missing");
  const data = new Uint8Array(await new Response(stored.body).arrayBuffer());
  return { data, filename: fileName(stored.contentType, stored.contentType === "application/pdf"), contentType: stored.contentType };
}

async function getFile(services: ReturnType<typeof getServices>, prescription: SavedPrescription) {
  return getFileAtPath(services, prescription.photoPath);
}

async function deletePhotoIfPossible(
  services: ReturnType<typeof getServices>,
  prescription: SavedPrescription,
): Promise<SavedPrescription> {
  if (!prescription.photoPath) return prescription;
  try {
    await services.storage.delete(prescription.photoPath);
    await services.database.forgetPhotos(prescription.id, [prescription.photoPath]);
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
  message: string = TEXT.scan.readFailed,
): Promise<ScanResult> {
  if (!scan) throw new Error("scan_not_found");
  const cleaned = await deletePhotoIfPossible(scan.services, scan.prescription);
  const failed: SavedPrescription = {
    ...cleaned,
    status: "failed",
    summary: message,
  };
  const saved = await saveStep(scan.services, scan.prescription.id, leaseToken, scan.state, failed);
  const pages = await scan.services.database.listScanPages(scan.prescription.id);
  return statusResult(saved, scan.state, pages);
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
  const pages = await services.database.listScanPages(prescription.id);
  return statusResult(await saveStep(services, prescription.id, leaseToken, nextState, updated), nextState, pages);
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
  const pageClass = classifyPageResult(results, 0);
  if (!decision.accepted) {
    await services.database.updateScanPage(prescription.id, 0, {
      status: "skipped",
      docType: pageClass.docType,
      classifyConfidence: pageClass.confidence,
      classificationStatus: pageClass.classificationStatus,
      error: pageClass.skipReason,
    });
    const rejected: SavedPrescription = {
      ...prescription,
      status: "rejected",
      docType: pageClass.docType,
      summary: [state.firstPageOnly ? TEXT.scan.firstPageOnly : null, decision.message].filter(Boolean).join(" "),
    };
    const pages = await services.database.listScanPages(prescription.id);
    return statusResult(await saveStep(services, prescription.id, leaseToken, state, rejected), state, pages);
  }

  await services.database.updateScanPage(prescription.id, 0, {
    status: "classified",
    docType: "Prescription",
    classifyConfidence: pageClass.confidence,
    classificationStatus: pageClass.classificationStatus,
  });

  const nextState = {
    ...state,
    partial: status.status === "partially_completed",
    lastProgressAt: new Date().toISOString(),
  };
  const reading: SavedPrescription = {
    ...prescription,
    status: "reading",
    docType: "Prescription",
    notSurePrescription: prescription.notSurePrescription || decision.notSure,
    summary: state.firstPageOnly ? TEXT.scan.firstPageOnly : null,
  };
  const pages = await services.database.listScanPages(prescription.id);
  return statusResult(await saveStep(services, prescription.id, leaseToken, nextState, reading), nextState, pages);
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
  const pages = await services.database.listScanPages(prescription.id);
  return statusResult(await saveStep(services, prescription.id, leaseToken, nextState, prescription), nextState, pages);
}

async function detectPrescriptionLanguage(
  current: Language,
  medicines: Medicine[],
  paper?: ReturnType<typeof paperFromExtraction>,
): Promise<Language> {
  if (current !== "en-IN") return current;
  const sample = [
    ...medicines.flatMap((m) => [m.name.value, m.originalLine.value, m.otherInstructions.value]),
    paper?.doctorName,
    paper?.advice,
  ]
    .filter(Boolean)
    .join(" ");
  const byScript = detectScriptLanguage(sample);
  if (byScript) return byScript;
  if (!sample.trim()) return current;
  try {
    const res = await identifyLanguage({ input: sample.slice(0, 500) });
    const detected = res.language_code;
    return LANGUAGES.has(detected as Language) && detected !== "en-IN" ? (detected as Language) : current;
  } catch {
    return current;
  }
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
  await services.database.updateScanPage(prescription.id, 0, {
    status: "extracted",
    extracted: (extraction as { result?: unknown })?.result ?? extraction,
    annotations: (extraction as { annotations?: unknown })?.annotations ?? null,
  });
  const paper = paperFromExtraction(extraction);
  const detectedLang = await detectPrescriptionLanguage(prescription.language, medicines, paper);
  const ready: SavedPrescription = {
    ...cleaned,
    language: detectedLang,
    safetyLine: SAFETY_LINE_BY_LANGUAGE[detectedLang],
    status: "ready",
    medicines,
    summary: terminalSummary(state, partial, medicines),
  };
  const nextState = { ...state, partial, paper };
  const pages = await services.database.listScanPages(prescription.id);
  return statusResult(await saveStep(services, prescription.id, leaseToken, nextState, ready), nextState, pages);
}

// --- Multi-page classify & serial extract ---

async function startMultiGateBatch(
  services: ReturnType<typeof getServices>,
  prescription: SavedPrescription,
  state: ScanWorkflowState,
  pages: ScanPageRecord[],
): Promise<ScanWorkflowState> {
  const pageGateJobs = { ...(state.pageGateJobs ?? {}) };
  const pending = pages.filter((p) => p.status === "queued" && !pageGateJobs[String(p.pageIndex)]);
  const batch = pending.slice(0, MAX_PARALLEL_CLASSIFY);
  if (batch.length === 0) return state;

  await Promise.all(
    batch.map(async (page) => {
      const file = await getFileAtPath(services, page.imageUrl);
      const job = await startGate({
        file: [{ ...file, filename: file.filename }],
        request: {
          config: classifyConfig as unknown as ClassifyConfig,
          max_pages: 1,
          language: prescription.language,
        },
      }, `${state.gateRequestKey}-p${page.pageIndex}`);
      pageGateJobs[String(page.pageIndex)] = job.job_id;
    }),
  );

  return { ...state, pageGateJobs, lastProgressAt: new Date().toISOString() };
}

async function startMultiGateStep(
  scan: NonNullable<Awaited<ReturnType<typeof loadAuthorizedScan>>>,
  leaseToken: string,
): Promise<ScanResult> {
  const { services, prescription, state } = scan;
  const pages = await services.database.listScanPages(prescription.id);
  const nextState = await startMultiGateBatch(services, prescription, state, pages);
  const updated = { ...prescription, status: "checking" as const };
  const saved = await saveStep(services, prescription.id, leaseToken, nextState, updated);
  return statusResult(saved, nextState, pages);
}

async function pollMultiGateStep(
  scan: NonNullable<Awaited<ReturnType<typeof loadAuthorizedScan>>>,
  leaseToken: string,
): Promise<ScanResult> {
  const { services, prescription, state } = scan;
  let pages = await services.database.listScanPages(prescription.id);
  const pageGateJobs = { ...(state.pageGateJobs ?? {}) };
  const inFlight = pages.filter((p) => p.status === "queued" && pageGateJobs[String(p.pageIndex)]);

  let notSure = prescription.notSurePrescription;
  let partial = state.partial;
  let firstRejectMessage: string | null = null;
  let firstRejectDocType: string | null = null;

  await Promise.all(
    inFlight.map(async (page) => {
      const jobId = pageGateJobs[String(page.pageIndex)];
      const status = await jobStatus(jobId);
      if (!TERMINAL_PROVIDER_STATES.has(status.status)) return;

      if (status.status !== "completed" && status.status !== "partially_completed") {
        await services.database.updateScanPage(prescription.id, page.pageIndex, {
          status: "failed",
          error: "classify_failed",
        });
        return;
      }

      if (status.status === "partially_completed") partial = true;
      const results = await jobResults(jobId);
      const decision = classifyPageResult(results, page.pageIndex);

      if (decision.accepted) {
        if (decision.notSure) notSure = true;
        await services.database.updateScanPage(prescription.id, page.pageIndex, {
          status: "classified",
          docType: "Prescription",
          classifyConfidence: decision.confidence,
          classificationStatus: decision.classificationStatus,
          error: decision.notSure ? TEXT.scan.pageUncertainBanner : null,
        });
      } else {
        if (!firstRejectMessage) {
          firstRejectMessage = decision.rejectMessage;
          firstRejectDocType = decision.docType;
        }
        await services.database.updateScanPage(prescription.id, page.pageIndex, {
          status: "skipped",
          docType: decision.docType,
          classifyConfidence: decision.confidence,
          classificationStatus: decision.classificationStatus,
          error: decision.skipReason,
        });
      }
    }),
  );

  pages = await services.database.listScanPages(prescription.id);
  const remainingQueued = pages.filter((p) => p.status === "queued");
  if (remainingQueued.length > 0) {
    const nextState = await startMultiGateBatch(
      services,
      prescription,
      { ...state, partial, lastProgressAt: new Date().toISOString() },
      pages,
    );
    const updated: SavedPrescription = { ...prescription, notSurePrescription: notSure };
    const saved = await saveStep(services, prescription.id, leaseToken, nextState, updated);
    return statusResult(saved, nextState, pages);
  }

  const classifiedPages = pages.filter((p) => p.status === "classified");
  if (classifiedPages.length === 0) {
    const fallbackReject =
      firstRejectMessage ??
      pages.find((p) => p.docType && p.docType !== "Prescription")?.error ??
      TEXT.scan.notPrescription;
    const rejected: SavedPrescription = {
      ...prescription,
      status: "rejected",
      docType: firstRejectDocType ?? "Other",
      summary: [state.firstPageOnly ? TEXT.scan.firstPageOnly : null, fallbackReject].filter(Boolean).join(" "),
    };
    const nextState = { ...state, partial, lastProgressAt: new Date().toISOString() };
    const saved = await saveStep(services, prescription.id, leaseToken, nextState, rejected);
    return statusResult(saved, nextState, pages);
  }

  const nextState: ScanWorkflowState = {
    ...state,
    partial,
    lastProgressAt: new Date().toISOString(),
  };
  const reading: SavedPrescription = {
    ...prescription,
    status: "reading",
    docType: "Prescription",
    notSurePrescription: notSure,
    summary: state.firstPageOnly ? TEXT.scan.firstPageOnly : null,
  };
  const saved = await saveStep(services, prescription.id, leaseToken, nextState, reading);
  return statusResult(saved, nextState, pages);
}

async function pollMultiReadStep(
  scan: NonNullable<Awaited<ReturnType<typeof loadAuthorizedScan>>>,
  leaseToken: string,
): Promise<ScanResult> {
  const { services, prescription, state } = scan;
  let pages = await services.database.listScanPages(prescription.id);
  const pageReadJobs = { ...(state.pageReadJobs ?? {}) };
  let currentIdx = state.currentReadPageIndex ?? null;
  let partial = state.partial;

  if (currentIdx !== null) {
    const jobId = pageReadJobs[String(currentIdx)];
    if (jobId) {
      const status = await jobStatus(jobId);
      if (!TERMINAL_PROVIDER_STATES.has(status.status)) {
        const saved = await saveStep(services, prescription.id, leaseToken, state, prescription);
        return statusResult(saved, state, pages);
      }
      if (status.status !== "completed" && status.status !== "partially_completed") {
        await services.database.updateScanPage(prescription.id, currentIdx, {
          status: "failed",
          error: "extract_failed",
        });
      } else {
        if (status.status === "partially_completed") partial = true;
        const extraction = await jobResults(jobId);
        await services.database.updateScanPage(prescription.id, currentIdx, {
          status: "extracted",
          extracted: (extraction as { result?: unknown })?.result ?? extraction,
          annotations: (extraction as { annotations?: unknown })?.annotations ?? null,
        });
      }
    }
    currentIdx = null;
    pages = await services.database.listScanPages(prescription.id);
  }

  // Cost guard: only ever extract pages with status === "classified" (never skipped/failed).
  const nextPage = pages.find((p) => p.status === "classified");
  if (nextPage) {
    const file = await getFileAtPath(services, nextPage.imageUrl);
    const job = await startRead({
      file: [file],
      schema: JSON.stringify(extractionSchema),
      language: prescription.language,
      mode: "basic",
      auto_orient: true,
    }, `${state.readRequestKey}-p${nextPage.pageIndex}`);
    pageReadJobs[String(nextPage.pageIndex)] = job.job_id;
    const nextState: ScanWorkflowState = {
      ...state,
      partial,
      pageReadJobs,
      currentReadPageIndex: nextPage.pageIndex,
      lastProgressAt: new Date().toISOString(),
    };
    const saved = await saveStep(services, prescription.id, leaseToken, nextState, prescription);
    return statusResult(saved, nextState, pages);
  }

  const extractedPages = pages.filter((p) => p.status === "extracted");
  const pageMedicines: PageMedicines[] = extractedPages.map((p) => ({
    pageIndex: p.pageIndex,
    medicines: medicinesFromExtraction({ result: p.extracted, annotations: p.annotations }),
  }));
  const mergedMedicines = mergePageMedicines(pageMedicines);
  const mergedPaper = mergePagePapers(
    extractedPages.map((p) => paperFromExtraction({ result: p.extracted, annotations: p.annotations })),
  );

  if (mergedMedicines.length === 0) {
    return finishFailure(scan, leaseToken, TEXT.scan.noMedicines);
  }

  const detectedLang = await detectPrescriptionLanguage(prescription.language, mergedMedicines, mergedPaper);
  const ready: SavedPrescription = {
    ...prescription,
    language: detectedLang,
    safetyLine: SAFETY_LINE_BY_LANGUAGE[detectedLang],
    status: "ready",
    docType: "Prescription",
    medicines: mergedMedicines,
    summary: terminalSummary(state, partial, mergedMedicines),
  };
  const nextState: ScanWorkflowState = {
    ...state,
    partial,
    currentReadPageIndex: null,
    paper: mergedPaper,
  };
  const saved = await saveStep(services, prescription.id, leaseToken, nextState, ready);
  return statusResult(saved, nextState, pages);
}

export async function pollScan(id: string, secret: string | null, userId?: string | null): Promise<ScanResult | null> {
  const scan = await loadAuthorizedScan(id, secret, userId);
  if (!scan) return null;
  if (isTerminal(scan.prescription.status)) {
    const rejectionExpired = isPastRetention(scan.prescription.createdAt);
    const keepForEvidence = Boolean(scan.state.multiPage) && scan.prescription.status === "ready" && !rejectionExpired;
    const cleaned = (scan.prescription.status === "rejected" && !rejectionExpired) || keepForEvidence
      ? scan.prescription
      : await deletePhotoIfPossible(scan.services, scan.prescription);
    const [turns, pages] = await Promise.all([
      scan.services.database.listScanTurns(cleaned.id),
      scan.services.database.listScanPages(cleaned.id),
    ]);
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
      ...statusResult(cleaned, scan.state, pages),
      turns,
      ...(explanation ? { explanation } : {}),
    };
  }

  const leaseToken = randomUUID();
  const claimed = await scan.services.database.claimScanStep(id, leaseToken, LEASE_SECONDS);
  if (!claimed) {
    const pages = await scan.services.database.listScanPages(id);
    return statusResult(scan.prescription, scan.state, pages);
  }

  try {
    if (scan.state.multiPage) {
      if (scan.prescription.status === "uploaded") return await startMultiGateStep(scan, leaseToken);
      if (scan.prescription.status === "checking") return await pollMultiGateStep(scan, leaseToken);
      if (scan.prescription.status === "reading") return await pollMultiReadStep(scan, leaseToken);
      return await finishFailure(scan, leaseToken);
    }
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
    isPhotoGone({ imageUrl: scan.prescription.photoPath, createdAt: scan.prescription.createdAt })
  ) throw new ScanRequestError("invalid_confirmation");

  const leaseToken = randomUUID();
  const claimed = await scan.services.database.claimScanStep(id, leaseToken, LEASE_SECONDS);
  if (!claimed) return statusResult(scan.prescription, scan.state);

  if (scan.state.multiPage) {
    const pages = await scan.services.database.listScanPages(id);
    await Promise.all(
      pages
        .filter((p) => p.status === "skipped")
        .map((p) => scan.services.database.updateScanPage(id, p.pageIndex, { status: "classified" })),
    );
  }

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
  const pages = await scan.services.database.listScanPages(id);
  return statusResult(saved, state, pages);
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
  const pages = await scan.services.database.listScanPages(id);
  return statusResult(saved, state, pages);
}

export function inputErrorStatus(error: unknown): number {
  if (error instanceof ScanInputError) return error.code === "file_too_large" ? 413 : 400;
  if (error instanceof ScanRequestError) return 400;
  if (error instanceof SarvamBusyError) return 429;
  if (error instanceof SarvamError) return error.status === 429 ? 429 : 503;
  return 503;
}
