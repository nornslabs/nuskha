import type { SarvamAIClient } from "sarvamai";

import type { CallAttemptRecord, CallConsentRecord, ReminderRecord } from "@/lib/calls/types";
import type { AnswerKind, AnswerPart, Message, Prescription, SavedPrescription, ShareLink } from "@/lib/records";
import type { ScanPageRecord, ScanPageSummary, ScanWorkflowRecord, ScanWorkflowState } from "@/lib/scan/types";

export type Service = {
  /** Resolves if the service answers with our credentials, rejects if not. */
  ping(): Promise<void>;
};

/** A file held in memory, so that a retry can send it again. */
export type UploadFile = { data: Uint8Array; filename: string; contentType: string };

type Request<T> = Omit<T, "file">;
type DocAi = SarvamAIClient["docAi"];
type Chat = SarvamAIClient["chat"];
type Tts = SarvamAIClient["textToSpeech"];
type Stt = SarvamAIClient["speechToText"];
type Text = SarvamAIClient["text"];

export type ClassifyRequest = Request<Parameters<DocAi["classify"]>[0]> & { file: UploadFile[] };
export type ExtractRequest = Request<Parameters<DocAi["extract"]>[0]> & { file: UploadFile[] };
export type ChatRequest = Omit<Parameters<Chat["completions"]>[0], "stream">;
export type SpeakRequest = Parameters<Tts["convert"]>[0];
export type TransliterateRequest = Parameters<Text["transliterate"]>[0];
export type TranslateRequest = Parameters<Text["translate"]>[0];
export type IdentifyLanguageRequest = Parameters<Text["identifyLanguage"]>[0];
export type TranscribeRequest = Request<Parameters<Stt["transcribe"]>[0]> & { file: UploadFile };

/** Never streamed, so the reply is one object. */
export type ChatResponse = Exclude<Awaited<ReturnType<Chat["completions"]>>, AsyncIterable<unknown>>;

export type CallOptions = { timeoutInSeconds: number };

/**
 * One request to Sarvam each, with no retries, limits or model defaults. App
 * code calls Sarvam through `@/lib/sarvam/calls`, never through these.
 */
export type SarvamService = Service & {
  classify(request: ClassifyRequest, options: CallOptions): Promise<Awaited<ReturnType<DocAi["classify"]>>>;
  extract(request: ExtractRequest, options: CallOptions): Promise<Awaited<ReturnType<DocAi["extract"]>>>;
  jobStatus(jobId: string, options: CallOptions): Promise<Awaited<ReturnType<DocAi["getStatus"]>>>;
  jobResults(jobId: string, options: CallOptions): Promise<Awaited<ReturnType<DocAi["getResults"]>>>;
  chat(request: ChatRequest, options: CallOptions): Promise<ChatResponse>;
  speak(request: SpeakRequest, options: CallOptions): Promise<Awaited<ReturnType<Tts["convert"]>>>;
  transliterate(
    request: TransliterateRequest,
    options: CallOptions,
  ): Promise<Awaited<ReturnType<Text["transliterate"]>>>;
  translate(request: TranslateRequest, options: CallOptions): Promise<Awaited<ReturnType<Text["translate"]>>>;
  identifyLanguage(
    request: IdentifyLanguageRequest,
    options: CallOptions,
  ): Promise<Awaited<ReturnType<Text["identifyLanguage"]>>>;
  transcribe(
    request: TranscribeRequest,
    options: CallOptions,
  ): Promise<Awaited<ReturnType<Stt["transcribe"]>>>;
};

export type RateLimit = { key: string; limit: number; windowSeconds: number };
/** `retryAfterMs` is how long until a slot frees up. */
export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterMs: number };
export type SpeechCacheClaim = "claimed" | "pending" | "ready";

export type ScanTurnRecord = {
  id: string;
  scanId: string;
  userId?: string | null;
  createdAt: string;
  questionText: string;
  answerText: string;
  answerAudioUrl: string | null;
  grounded: boolean;
  /** "answer" for a turn saved before kinds were kept. */
  kind?: AnswerKind;
  /** Empty when no part of it has a label. */
  parts?: AnswerPart[];
};

export type NewScanTurn = Omit<ScanTurnRecord, "id" | "createdAt">;

export type RecentTurn = Pick<ScanTurnRecord, "scanId" | "questionText" | "answerText">;

export type StoredPhoto = { prescriptionId: string; path: string };

export type ConversationRecord = {
  id: string;
  userId?: string | null;
  /** The login session it was started in. Null once that session ends. */
  sessionId?: string | null;
  createdAt: string;
};

export type UserPrefsRecord = {
  userId: string;
  language: string | null;
  answerMode: "voice" | "text";
  memoryEnabled?: boolean;
  updatedAt: string;
};

export type MemoryFactKind = "allergy" | "condition" | "routine" | "preference" | "other";

export type MemoryFactRecord = {
  id: string;
  userId: string;
  person: string;
  kind: MemoryFactKind;
  fact: string;
  sourceTurnId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MemoryEpisodeRecord = {
  id: string;
  userId: string;
  conversationId: string;
  person: string;
  summary: string;
  medicines: string[];
  happenedAt: string;
  createdAt: string;
};

/** What the labels of one medicine say, in phrases the app has checked, or what a person wrote of it. */
export type MedicineInfoRecord = {
  /** Its ingredients, as American labels name them, each with the salt if the paper has one. */
  name: string;
  /** Null when no label matches. With uses or side effects all the same, they were written by hand. */
  labelId: string | null;
  uses: string[];
  sideEffects: string[];
  /** ISO 8601, UTC. */
  fetchedAt: string;
};

export type DatabaseService = Service & {
  findMedicineInfo(name: string): Promise<MedicineInfoRecord | null>;
  /** Replaces what was saved under the same name. */
  saveMedicineInfo(record: MedicineInfoRecord): Promise<void>;
  /**
   * Creates the prescription, or replaces it and its medicines in one step. Its
   * messages, creation time, secret hash and person stay as they were first
   * saved: the person changes only through setPerson.
   */
  savePrescription(prescription: Prescription): Promise<void>;
  findPrescription(id: string): Promise<SavedPrescription | null>;
  deletePrescription(id: string): Promise<void>;
  /**
   * Names who it is for and changes nothing else. Superseded when another name
   * was chosen after `chosenAt`; missing unless `userId` owns it.
   */
  setPerson(id: string, userId: string, person: string, chosenAt: Date): Promise<"saved" | "superseded" | "missing">;
  createScanWorkflow(workflow: ScanWorkflowRecord): Promise<void>;
  findScanWorkflow(id: string): Promise<ScanWorkflowRecord | null>;
  claimSpeechCache(input: {
    key: string;
    path: string;
    leaseToken: string;
    leaseSeconds: number;
  }): Promise<SpeechCacheClaim>;
  completeSpeechCache(key: string, leaseToken: string): Promise<boolean>;
  releaseSpeechCache(key: string, leaseToken: string): Promise<void>;
  claimScanStep(id: string, leaseToken: string, leaseSeconds: number): Promise<boolean>;
  finishScanStep(
    id: string,
    leaseToken: string,
    state: ScanWorkflowState,
    prescription: Prescription,
  ): Promise<boolean>;
  /** Rejects if there is no such prescription. */
  addMessage(prescriptionId: string, message: Message): Promise<void>;
  /** Rejects if the token is taken or there is no such prescription. */
  saveShareLink(link: ShareLink): Promise<void>;
  /** Returns expired links too: the caller decides what expiry means. */
  findShareLink(token: string): Promise<ShareLink | null>;
  /** Removes a prescription's share links, returning their audio paths. */
  deleteShareLinks(prescriptionId: string): Promise<string[]>;
  /**
   * Takes a scan out of every list, and its paper out of what is recognised,
   * before its files go. The record stays until deletePrescription.
   */
  startDeleting(id: string): Promise<void>;
  /** The same for the cleanup, which must not take what has become a prescription since it looked. */
  startDeletingAbandoned(id: string): Promise<boolean>;
  /** False once a scan is deleted, or being deleted. */
  isKept(id: string): Promise<boolean>;
  /**
   * Scans started at or before `before` that no one can open as a prescription
   * (refused, failed or never finished, or with no owner), and those of any age
   * whose deleting has started.
   */
  listScansToDelete(before: Date): Promise<string[]>;
  /** Remembers that this user's scans up to `upTo` are to go. An earlier time never replaces a later one. */
  recordDeleteEverything(userId: string, upTo: Date): Promise<void>;
  deletedEverythingUpTo(userId: string): Promise<Date | null>;
  /** Every scan of this user started at or before `before`, in any status. */
  listUserScanIds(userId: string, before: Date): Promise<string[]>;
  /** Photos still on record, of scans started at or before `before`. */
  listPhotos(before: Date): Promise<StoredPhoto[]>;
  /** Drops these photos from a prescription and its pages. All else about them stays. */
  forgetPhotos(prescriptionId: string, paths: string[]): Promise<void>;
  listExpiredShareLinks(now: Date): Promise<ShareLink[]>;
  deleteShareLink(token: string): Promise<void>;
  /** True while a link to this audio is still open. */
  isAudioShared(audioPath: string, now: Date): Promise<boolean>;
  saveCallConsent(consent: CallConsentRecord): Promise<void>;
  findCallConsent(prescriptionId: string): Promise<CallConsentRecord | null>;
  listCallConsentsWithSchedules(): Promise<CallConsentRecord[]>;
  saveCallAttempt(attempt: CallAttemptRecord): Promise<void>;
  findCallAttempt(attemptId: string): Promise<CallAttemptRecord | null>;
  /** Atomically marks an attempt processed; returns false if already processed (R9.8). */
  claimCallAttemptProcessing(attemptId: string, patch: Partial<CallAttemptRecord>): Promise<boolean>;
  hasDailyFamilyAlert(prescriptionId: string, medicine: string, dayKey: string): Promise<boolean>;
  recordDailyFamilyAlert(prescriptionId: string, medicine: string, dayKey: string): Promise<void>;
  saveScanTurn(turn: NewScanTurn): Promise<ScanTurnRecord>;
  listScanTurns(scanId: string): Promise<ScanTurnRecord[]>;
  listScanTurnsForScans(scanIds: string[]): Promise<ScanTurnRecord[]>;
  /**
   * The newest turns about this scan and the others in its conversation, oldest
   * first. Only what belongs to `userId` is read, turns and scans alike.
   */
  listRecentTurns(input: { userId: string; scanId: string; conversationId: string | null; limit: number }): Promise<RecentTurn[]>;
  createConversation(id?: string, userId?: string, sessionId?: string): Promise<ConversationRecord>;
  findConversation(id: string): Promise<ConversationRecord | null>;
  listConversations(userId: string): Promise<ConversationRecord[]>;
  /** Those of this user started at or before `before` that no longer hold a scan. */
  deleteEmptyConversations(userId: string, before: Date): Promise<void>;
  listConversationScans(conversationId: string): Promise<SavedPrescription[]>;
  listUserPrescriptions(userId: string): Promise<SavedPrescription[]>;
  getPrefs(userId: string): Promise<UserPrefsRecord | null>;
  upsertPrefs(
    userId: string,
    patch: { language?: string | null; answerMode?: "voice" | "text"; memoryEnabled?: boolean },
  ): Promise<UserPrefsRecord>;
  createScanPages(pages: ScanPageRecord[]): Promise<void>;
  listScanPages(scanId: string): Promise<ScanPageRecord[]>;
  listScanPageSummariesForScans(scanIds: string[]): Promise<Record<string, ScanPageSummary[]>>;
  listUserConversationCounts(userId: string): Promise<Record<string, number>>;
  updateScanPage(scanId: string, pageIndex: number, patch: Partial<ScanPageRecord>): Promise<void>;
  findUserScanByImageHash(userId: string, hashes: string[]): Promise<SavedPrescription | null>;
  hasFamilyCallAttemptBetween(prescriptionId: string, startIso: string, endIso: string): Promise<boolean>;
  countFamilyCallAttemptsBetween(prescriptionId: string, startIso: string, endIso: string): Promise<number>;
  hasPatientCallAttemptBetween(prescriptionId: string, startIso: string, endIso: string): Promise<boolean>;
  getRemindersForScan(scanId: string, userId: string): Promise<ReminderRecord[]>;
  upsertReminder(input: {
    userId: string;
    scanId: string;
    timeOfDay: string;
    timezone?: string;
    days?: number | null;
    endsAt?: string | null;
    enabled: boolean;
  }): Promise<ReminderRecord>;
  setRemindersEnabledForScan(scanId: string, userId: string, enabled: boolean): Promise<ReminderRecord[]>;
  listEnabledReminders(): Promise<ReminderRecord[]>;
  /**
   * Takes one slot under `key`, allowing at most `limit` in any window of
   * `windowSeconds`, counted across every server instance. A refusal takes none.
   */
  takeRateLimit(limit: RateLimit): Promise<RateLimitResult>;
  listMemoryFacts(userId: string, person?: string): Promise<MemoryFactRecord[]>;
  saveMemoryFact(input: {
    userId: string;
    person: string;
    kind: MemoryFactKind;
    fact: string;
    sourceTurnId?: string | null;
    replaceId?: string | null;
  }): Promise<MemoryFactRecord>;
  deleteMemoryFact(userId: string, id: string): Promise<boolean>;
  listMemoryEpisodes(userId: string, person?: string): Promise<MemoryEpisodeRecord[]>;
  saveMemoryEpisode(input: {
    userId: string;
    conversationId: string;
    person: string;
    summary: string;
    medicines: string[];
    happenedAt: string;
  }): Promise<MemoryEpisodeRecord | null>;
  deleteMemoryEpisode(userId: string, id: string): Promise<boolean>;
  deleteConversationEpisodes(userId: string, conversationId: string): Promise<void>;
  deleteAllMemory(userId: string): Promise<void>;
};

export type StoredFile = { body: ReadableStream<Uint8Array>; contentType: string };

/** Private files: nothing here has a public address, so the app serves them. */
export type StorageService = Service & {
  /** Replaces whatever was at the path. The file stays until it is deleted. */
  save(path: string, data: Uint8Array<ArrayBuffer>, contentType: string, options?: { ttlDays?: number }): Promise<void>;
  read(path: string): Promise<StoredFile | null>;
  delete(path: string): Promise<void>;
  /** Every saved path that starts with `prefix`. */
  list(prefix: string): Promise<string[]>;
};

/** General medicine information, from a public source that is told nothing but the name. */
export type MedicineLabelService = {
  /**
   * The labels that name all of these ingredients, unchecked: they may name more.
   * Empty when there is none. Rejects, with a code only, when the source cannot say.
   */
  find(ingredients: readonly string[]): Promise<unknown[]>;
};

export type Services = {
  sarvam: SarvamService;
  database: DatabaseService;
  storage: StorageService;
  medicineLabels: MedicineLabelService;
};

/** What the app cannot run without, as the health check reports it. */
export type ServiceName = Exclude<keyof Services, "medicineLabels">;
