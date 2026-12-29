import { createHmac, timingSafeEqual } from "node:crypto";
import { isAuthorizedPrescription, secretMatches } from "@/lib/access";
import { getUserPhonesDecrypted } from "@/lib/auth/phones";
import { SAFETY_LINE_BY_LANGUAGE } from "@/lib/explain/copy";
import { lookUpMedicine } from "@/lib/medicine-info/lookup";
import { ingredientsOnPaper, spokenName } from "@/lib/medicine-info/on-paper";
import { sayInfo } from "@/lib/medicine-info/say";
import { readableMedicine } from "@/lib/readable";
import type { Language, SavedPrescription } from "@/lib/records";
import { isVoiceAgentConfigured, placeOutboundCall } from "@/lib/sarvam/voiceAgent";
import { buildDoseTimeline } from "@/lib/schedule/timeline";
import { getServices } from "@/lib/services";
import { createShareLink } from "@/lib/share/workflow";
import {
  listAppointments,
  listCallCardsForScan,
  listMedicinePurchases,
  listRecentReadings,
  listRefillRequests,
  listSideEffectReports,
} from "@/lib/tools/store";
import { decryptPhone, encryptPhone, maskEncryptedPhone, normalizePhone } from "./crypto";
import type { CallAttemptStatus, CallConsentRecord, CallTakenStatus } from "./types";

const TIME_HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const LANGUAGE_NAME: Record<Language, string> = {
  "en-IN": "English",
  "hi-IN": "Hindi",
  "bn-IN": "Bengali",
  "mr-IN": "Marathi",
  "ta-IN": "Tamil",
  "te-IN": "Telugu",
  "kn-IN": "Kannada",
  "gu-IN": "Gujarati",
  "pa-IN": "Punjabi",
  "ml-IN": "Malayalam",
  "od-IN": "Odia",
};

export class CallWorkflowError extends Error {
  constructor(
    readonly code:
      | "calling_disabled"
      | "no_consent"
      | "invalid_phone"
      | "invalid_time"
      | "not_ready",
  ) {
    super(code);
    this.name = "CallWorkflowError";
  }
}

export function isCallingEnabled(): boolean {
  return process.env.CALLING_ENABLED !== "0" && isVoiceAgentConfigured();
}

function localDate(now: Date, offsetMinutes: number): Date {
  return new Date(now.getTime() + offsetMinutes * 60_000);
}

export function localDayKey(now = new Date(), offsetMinutes = 330): string {
  return localDate(now, offsetMinutes).toISOString().slice(0, 10);
}

function localDayBoundsIso(now: Date, offsetMinutes: number): { startIso: string; endIso: string } {
  const local = localDate(now, offsetMinutes);
  const startMs = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - offsetMinutes * 60_000;
  return {
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(startMs + 86_400_000).toISOString(),
  };
}

export function localTimeKey(now = new Date(), offsetMinutes = 330): string {
  return localDate(now, offsetMinutes).toISOString().slice(11, 16);
}

async function authorizedPrescription(id: string, secret: string | null, userId?: string | null): Promise<SavedPrescription | null> {
  const prescription = await getServices().database.findPrescription(id);
  if (!isAuthorizedPrescription(prescription, secret, userId)) return null;
  if (prescription.status !== "ready") throw new CallWorkflowError("not_ready");
  return prescription;
}

export type ConsentInput = {
  patientPhone?: string | null;
  patientConsented?: boolean;
  familyPhone?: string | null;
  familyConsented?: boolean;
  dailyTimes?: string[];
  timezoneOffsetMinutes?: number;
};

export type ConsentSummary = {
  callingEnabled: boolean;
  patientPhoneMasked: string | null;
  patientConsented: boolean;
  familyPhoneMasked: string | null;
  familyConsented: boolean;
  dailyTimes: string[];
  timezoneOffsetMinutes: number;
};

export async function getConsentSummary(id: string, secret: string | null, userId?: string | null): Promise<ConsentSummary | null> {
  const prescription = await authorizedPrescription(id, secret, userId);
  if (!prescription) return null;
  const consent = await getServices().database.findCallConsent(id);
  const derivedTimes = buildDoseTimeline(prescription.medicines).dailyTimes.filter((t) => TIME_HHMM.test(t));
  return {
    callingEnabled: isCallingEnabled(),
    patientPhoneMasked: maskEncryptedPhone(consent?.patientPhoneEncrypted ?? null),
    patientConsented: consent?.patientConsented ?? false,
    familyPhoneMasked: maskEncryptedPhone(consent?.familyPhoneEncrypted ?? null),
    familyConsented: consent?.familyConsented ?? false,
    dailyTimes: consent?.dailyTimes?.length ? consent.dailyTimes : derivedTimes,
    timezoneOffsetMinutes: consent?.timezoneOffsetMinutes ?? 330,
  };
}

export async function saveConsent(
  id: string,
  secret: string | null,
  input: ConsentInput,
  userId?: string | null,
): Promise<ConsentSummary | null> {
  const prescription = await authorizedPrescription(id, secret, userId);
  if (!prescription) return null;

  const { database } = getServices();
  const existing = await database.findCallConsent(id);

  let patientPhoneEncrypted = existing?.patientPhoneEncrypted ?? null;
  if (input.patientPhone !== undefined) {
    if (input.patientPhone === null || input.patientPhone.trim() === "") {
      patientPhoneEncrypted = null;
    } else {
      const normalized = normalizePhone(input.patientPhone);
      if (!normalized) throw new CallWorkflowError("invalid_phone");
      patientPhoneEncrypted = encryptPhone(normalized);
    }
  }

  let familyPhoneEncrypted = existing?.familyPhoneEncrypted ?? null;
  if (input.familyPhone !== undefined) {
    if (input.familyPhone === null || input.familyPhone.trim() === "") {
      familyPhoneEncrypted = null;
    } else {
      const normalized = normalizePhone(input.familyPhone);
      if (!normalized) throw new CallWorkflowError("invalid_phone");
      familyPhoneEncrypted = encryptPhone(normalized);
    }
  }

  const derivedTimes = buildDoseTimeline(prescription.medicines).dailyTimes.filter((t) => TIME_HHMM.test(t));
  const dailyTimes = input.dailyTimes ?? (existing?.dailyTimes?.length ? existing.dailyTimes : derivedTimes);
  for (const time of dailyTimes) {
    if (!TIME_HHMM.test(time)) throw new CallWorkflowError("invalid_time");
  }

  const record: CallConsentRecord = {
    prescriptionId: id,
    patientPhoneEncrypted,
    patientConsented: input.patientConsented ?? existing?.patientConsented ?? false,
    familyPhoneEncrypted,
    familyConsented: input.familyConsented ?? existing?.familyConsented ?? false,
    dailyTimes: [...new Set(dailyTimes)].sort(),
    timezoneOffsetMinutes: input.timezoneOffsetMinutes ?? existing?.timezoneOffsetMinutes ?? 330,
    updatedAt: new Date().toISOString(),
  };

  await database.saveCallConsent(record);
  return {
    callingEnabled: isCallingEnabled(),
    patientPhoneMasked: maskEncryptedPhone(record.patientPhoneEncrypted),
    patientConsented: record.patientConsented,
    familyPhoneMasked: maskEncryptedPhone(record.familyPhoneEncrypted),
    familyConsented: record.familyConsented,
    dailyTimes: record.dailyTimes,
    timezoneOffsetMinutes: record.timezoneOffsetMinutes,
  };
}

function webhookBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

function buildFactualFamilyMessage(person: string | null, medicine: string, taken: CallTakenStatus | null, sideEffect: boolean): string {
  const who = person?.trim() || "Your family member";
  if (sideEffect) {
    return `${who} reported a side effect with ${medicine}. You can call them now.`;
  }
  if (taken === "stopped") {
    return `${who} said they stopped taking ${medicine}. You can call them now.`;
  }
  return `${who} said they have not taken ${medicine} today. You can call them now.`;
}

const CALL_LOOKUP_TIMEOUT_MS = 4_000;

/** Every medicine's sentence for a call. One not explained yet is left for the pharmacist. */
function sentenceFor(medicine: SavedPrescription["medicines"][number]): string {
  return medicine.spokenSentence ?? `${readableMedicine(medicine).name.value ?? "Medicine"}: please confirm with your pharmacist.`;
}

function withTimeout<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

async function lookupMedicineSummary(
  medicine: SavedPrescription["medicines"][number],
  language: Language,
): Promise<string | null> {
  const name = spokenName(medicine);
  const ingredients = ingredientsOnPaper(medicine);
  if (!name || !ingredients) return null;
  const work = (async () => {
    const result = await lookUpMedicine(ingredients);
    if (result.status !== "found") return null;
    return await sayInfo(name, result.info, ["uses", "sideEffects"], language);
  })().catch((error: unknown) => {
    console.warn("calls: medicine lookup failed", error instanceof Error ? error.name : "unknown");
    return null;
  });
  return withTimeout(work, CALL_LOOKUP_TIMEOUT_MS, null);
}

/**
 * Fetches uses and side effects for every medicine in parallel (`Promise.all`) before
 * placing or answering a voice call so the agent can answer why a medicine was prescribed
 * and what its common side effects are. Never throws or blocks a call on lookup failure.
 */
async function enrichMedicinesForCall(
  medicines: SavedPrescription["medicines"],
  language: Language,
  refillOwner?: { userId: string | null; scanId: string },
): Promise<{ medicinesText: string; medicineInfoText: string }> {
  const [summaries, refills] = await Promise.all([
    Promise.all(medicines.map((medicine) => lookupMedicineSummary(medicine, language))),
    refillOwner?.userId
      ? listRefillRequests(refillOwner.userId, [refillOwner.scanId]).catch(() => [])
      : Promise.resolve([]),
  ]);
  const refillLines = refills
    .filter((r) => r.status === "requested")
    .map((r) => `a refill for ${r.medicine} has been requested.`);
  const medicinesText = [
    ...medicines.map((medicine, index) => {
      const base = sentenceFor(medicine);
      const info = summaries[index];
      return info ? `${base} ${info}` : base;
    }),
    ...refillLines,
  ].join(" ");
  const medicineInfoText = summaries.filter((s): s is string => Boolean(s)).join(" ");
  return { medicinesText, medicineInfoText };
}

function formatTime12ForCall(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? "pm" : "am";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

async function loadCallMemory(
  userId: string | null | undefined,
  scanId: string,
): Promise<{ reminder_times: string; last_reading: string }> {
  if (!userId) return { reminder_times: "none", last_reading: "none" };
  const [reminders, readings] = await Promise.all([
    getServices().database.getRemindersForScan(scanId, userId).catch(() => []),
    listRecentReadings(userId, 5).catch(() => []),
  ]);
  const times = reminders.filter((r) => r.enabled).map((r) => formatTime12ForCall(r.timeOfDay));
  const latestByKind = new Map<string, string>();
  for (const r of readings) {
    if (!latestByKind.has(r.kind)) latestByKind.set(r.kind, `${r.kind} ${r.value}`);
  }
  return {
    reminder_times: times.length > 0 ? times.join(", ") : "none",
    last_reading: latestByKind.size > 0 ? [...latestByKind.values()].join(", ") : "none",
  };
}

const MAX_CONTEXT_TEXT = 2_000;

function clipText(value: string, max = MAX_CONTEXT_TEXT): string {
  const cleaned = value.replace(/\s+/gu, " ").trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max - 3).trimEnd()}...`;
}

type FamilyCallContext = {
  medicines: string;
  refill_requests: string;
  side_effects: string;
  appointments: string;
  purchases: string;
  readings: string;
  patient_requests: string;
  recent_calls: string;
  recent_questions: string;
  memory_notes: string;
  reminder_times: string;
  last_reading: string;
  full_context: string;
  contextSummary: string;
};

async function loadFamilyCallContext(
  userId: string | null | undefined,
  prescription: SavedPrescription,
): Promise<FamilyCallContext> {
  const medicines = prescription.medicines.map(sentenceFor).join(" ") || "none";
  if (!userId) {
    return {
      medicines,
      refill_requests: "none",
      side_effects: "none",
      appointments: "none",
      purchases: "none",
      readings: "none",
      patient_requests: "none",
      recent_calls: "none",
      recent_questions: "none",
      memory_notes: "none",
      reminder_times: "none",
      last_reading: "none",
      full_context: medicines === "none" ? "none" : `Medicines: ${medicines}`,
      contextSummary: "",
    };
  }

  const database = getServices().database;
  const person = prescription.person ?? undefined;
  const [
    memory,
    refills,
    sideEffects,
    appointments,
    readings,
    purchases,
    calls,
    turns,
    facts,
    episodes,
  ] = await Promise.all([
    loadCallMemory(userId, prescription.id),
    listRefillRequests(userId).catch(() => []),
    listSideEffectReports(userId).catch(() => []),
    listAppointments(userId).catch(() => []),
    listRecentReadings(userId, 10).catch(() => []),
    listMedicinePurchases(userId, prescription.id).catch(() => []),
    listCallCardsForScan(prescription.id, userId).catch(() => []),
    database.listScanTurns(prescription.id).catch(() => []),
    database.listMemoryFacts(userId, person).catch(() => []),
    database.listMemoryEpisodes(userId, person).catch(() => []),
  ]);

  const refillLines = refills.slice(0, 10).map((r) => {
    const qty = r.quantity ? `${r.quantity}, ` : "";
    return `refill for ${r.medicine} (${qty}${r.status})`;
  });
  const sideEffectLines = sideEffects
    .slice(0, 10)
    .map((s) => `side effect for ${s.medicine}: ${s.symptom}`);
  const appointmentLines = appointments
    .slice(0, 10)
    .map((a) =>
      `${a.type} appointment for ${a.item} on ${a.appointmentDate}${a.slot ? ` at ${a.slot}` : ""} (${a.status})`,
    );
  const purchaseLines = purchases.slice(0, 10).map((p) =>
    p.requiredQty !== null
      ? `${p.medicineName}: bought ${p.boughtQty} of ${p.requiredQty} ${p.unit}`
      : `${p.medicineName}: bought ${p.boughtQty} ${p.unit}`,
  );
  const readingLines = readings.slice(0, 10).map((r) => `${r.kind} ${r.value}`);
  const callLines = calls.slice(0, 5).map((c) => {
    const summaryPart = c.summary ? `: ${clipText(c.summary, 220)}` : "";
    return `${c.kind} call (${c.status})${summaryPart}`;
  });
  const turnLines = turns.slice(-6).map((t) =>
    `Q: ${clipText(t.questionText, 120)} A: ${clipText(t.answerText, 180)}`,
  );
  const memoryLines = [
    ...facts.slice(0, 10).map((f) => f.fact),
    ...episodes.slice(0, 5).map((e) => e.summary),
  ];

  const requestLines = [...refillLines, ...sideEffectLines, ...appointmentLines];
  const refill_requests = refillLines.length > 0 ? refillLines.join("; ") : "none";
  const side_effects = sideEffectLines.length > 0 ? sideEffectLines.join("; ") : "none";
  const appointmentsText = appointmentLines.length > 0 ? appointmentLines.join("; ") : "none";
  const purchasesText = purchaseLines.length > 0 ? purchaseLines.join("; ") : "none";
  const readingsText = readingLines.length > 0 ? readingLines.join("; ") : "none";
  const patient_requests = requestLines.length > 0 ? requestLines.join("; ") : "none";
  const recent_calls = callLines.length > 0 ? callLines.join(" | ") : "none";
  const recent_questions = turnLines.length > 0 ? turnLines.join(" | ") : "none";
  const memory_notes = memoryLines.length > 0 ? memoryLines.join("; ") : "none";

  const fullParts: string[] = [];
  if (medicines !== "none") fullParts.push(`Medicines: ${medicines}`);
  if (refill_requests !== "none") fullParts.push(`Refills: ${refill_requests}`);
  if (side_effects !== "none") fullParts.push(`Side effects: ${side_effects}`);
  if (appointmentsText !== "none") fullParts.push(`Appointments: ${appointmentsText}`);
  if (purchasesText !== "none") fullParts.push(`Purchases: ${purchasesText}`);
  if (readingsText !== "none") fullParts.push(`Readings: ${readingsText}`);
  if (memory.reminder_times !== "none") fullParts.push(`Reminders: ${memory.reminder_times}`);
  if (recent_calls !== "none") fullParts.push(`Recent calls: ${recent_calls}`);
  if (recent_questions !== "none") fullParts.push(`Recent questions: ${recent_questions}`);
  if (memory_notes !== "none") fullParts.push(`Notes: ${memory_notes}`);

  const summaryParts: string[] = [];
  if (requestLines.length > 0) summaryParts.push(...requestLines);
  if (purchaseLines.length > 0) summaryParts.push(`purchases: ${purchaseLines.join(", ")}`);
  if (memory.last_reading !== "none") summaryParts.push(`latest reading: ${memory.last_reading}`);
  if (callLines.length > 0) summaryParts.push(`recent calls: ${callLines.join("; ")}`);
  if (turnLines.length > 0) summaryParts.push(`recent questions: ${turnLines.join("; ")}`);
  if (memoryLines.length > 0) summaryParts.push(`notes: ${memoryLines.join("; ")}`);

  return {
    medicines: clipText(medicines),
    refill_requests: clipText(refill_requests),
    side_effects: clipText(side_effects),
    appointments: clipText(appointmentsText),
    purchases: clipText(purchasesText),
    readings: clipText(readingsText),
    patient_requests: clipText(patient_requests),
    recent_calls: clipText(recent_calls),
    recent_questions: clipText(recent_questions),
    memory_notes: clipText(memory_notes),
    reminder_times: memory.reminder_times,
    last_reading: memory.last_reading,
    full_context: clipText(fullParts.join(". "), 3_000) || "none",
    contextSummary: summaryParts.length > 0 ? clipText(`Patient context: ${summaryParts.join("; ")}.`, 2_000) : "",
  };
}

async function placeOutbound(input: {
  prescription: SavedPrescription;
  phone: string;
  kind: "patient" | "family";
  retryCount: number;
  agentVariables: Record<string, string>;
}): Promise<{ disabled: true } | { disabled: false; attemptId: string }> {
  return placeOutboundCall({
    to: input.phone,
    kind: input.kind,
    scanId: input.prescription.id,
    variables: input.agentVariables,
    languageName: LANGUAGE_NAME[input.prescription.language],
    retryCount: input.retryCount,
  });
}

export async function placePatientCall(
  id: string,
  secret: string | null,
  options: { now?: Date; retryCount?: number; userId?: string | null } = {},
): Promise<{ attemptId: string; disabled?: false } | { disabled: true } | null> {
  if (!isVoiceAgentConfigured()) return { disabled: true };
  if (process.env.CALLING_ENABLED === "0") throw new CallWorkflowError("calling_disabled");
  const prescription = await authorizedPrescription(id, secret, options.userId);
  if (!prescription) return null;

  const consent = await getServices().database.findCallConsent(id);
  const callUserId = prescription.userId ?? options.userId ?? null;
  const userPhones = await getUserPhonesDecrypted(callUserId);
  const demoPhone = process.env.DEMO_PHONE?.trim() || null;
  const targetPhone = consent?.patientConsented && consent.patientPhoneEncrypted
    ? decryptPhone(consent.patientPhoneEncrypted)
    : userPhones.patientPhone ?? demoPhone;
  if (!targetPhone) {
    throw new CallWorkflowError("no_consent");
  }

  const [{ medicinesText }, memory] = await Promise.all([
    enrichMedicinesForCall(
      prescription.medicines,
      prescription.language,
      { userId: callUserId, scanId: prescription.id },
    ),
    loadCallMemory(callUserId, prescription.id),
  ]);
  const safetyLine = prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language];
  const familyArmed = Boolean(
    (consent?.familyConsented && consent.familyPhoneEncrypted) ||
      userPhones.familyPhone ||
      process.env.FAMILY_PHONE?.trim(),
  );

  const result = await placeOutbound({
    prescription,
    phone: targetPhone,
    kind: "patient",
    retryCount: options.retryCount ?? 0,
    agentVariables: {
      patient_name: prescription.person ?? "Patient",
      person: prescription.person ?? "Patient",
      medicines: medicinesText,
      family_relation: prescription.person ?? "Patient",
      escalation_armed: familyArmed ? "true" : "false",
      safety_line: safetyLine,
      reminder_times: memory.reminder_times,
      last_reading: memory.last_reading,
    },
  });

  if (result.disabled) return { disabled: true };
  return { attemptId: result.attemptId };
}

export async function placeFamilyCall(
  id: string,
  secret: string | null,
  options: { retryCount?: number; userId?: string | null; escalationReason?: string } = {},
): Promise<{ attemptId: string; disabled?: false } | { disabled: true } | null> {
  if (!isVoiceAgentConfigured()) return { disabled: true };
  if (process.env.CALLING_ENABLED === "0") throw new CallWorkflowError("calling_disabled");
  const prescription = await authorizedPrescription(id, secret, options.userId);
  if (!prescription) return null;

  const consent = await getServices().database.findCallConsent(id);
  const callUserId = prescription.userId ?? options.userId ?? null;
  const userPhones = await getUserPhonesDecrypted(callUserId);
  const familyPhone = consent?.familyConsented && consent.familyPhoneEncrypted
    ? decryptPhone(consent.familyPhoneEncrypted)
    : userPhones.familyPhone ?? (process.env.FAMILY_PHONE?.trim() || null);
  if (!familyPhone) {
    throw new CallWorkflowError("no_consent");
  }

  const firstMedicine = prescription.medicines[0]?.name.value ?? "medicine";
  const [share, familyContext] = await Promise.all([
    createShareLink(
      prescription.id,
      null,
      null,
      callUserId,
    ).catch(() => null),
    loadFamilyCallContext(callUserId, prescription),
  ]);
  const safetyLine = prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language];
  const who = prescription.person?.trim() || "Your family member";
  const baseReport =
    options.escalationReason === "side_effect"
      ? `${who} reported a side effect with ${firstMedicine}. You can call them now.`
      : options.escalationReason === "emergency"
        ? `${who} raised an emergency alert. Please check on them right away.`
        : buildFactualFamilyMessage(prescription.person, firstMedicine, "not_yet", false);
  const report = familyContext.contextSummary ? `${baseReport} ${familyContext.contextSummary}` : baseReport;

  const result = await placeOutbound({
    prescription,
    phone: familyPhone,
    kind: "family",
    retryCount: options.retryCount ?? 0,
    agentVariables: {
      escalation_reason: options.escalationReason ?? "manual",
      missed_medicines: firstMedicine,
      family_name: "Family",
      family_relation: prescription.person ?? "Patient",
      audio_link: share ? `${webhookBaseUrl()}${share.url}` : "",
      report,
      safety_line: safetyLine,
      medicines: familyContext.medicines,
      refill_requests: familyContext.refill_requests,
      side_effects: familyContext.side_effects,
      appointments: familyContext.appointments,
      purchases: familyContext.purchases,
      readings: familyContext.readings,
      patient_requests: familyContext.patient_requests,
      patient_refill_request: familyContext.contextSummary || "none",
      recent_calls: familyContext.recent_calls,
      recent_questions: familyContext.recent_questions,
      memory_notes: familyContext.memory_notes,
      reminder_times: familyContext.reminder_times,
      last_reading: familyContext.last_reading,
      full_context: familyContext.full_context,
    },
  });

  if (result.disabled) return { disabled: true };
  return { attemptId: result.attemptId };
}

export type WebhookPayload = {
  attempt_id: string;
  status: Exclude<CallAttemptStatus, "placed" | "pending">;
  duration?: number | null;
  failure_reason?: string | null;
  output_agent_variables?: {
    took_medicine?: string | null;
    mentions_side_effect?: boolean | string | null;
    missed_medicines?: string | string[] | null;
    family_name?: string | null;
    family_relation?: string | null;
    medicine?: string | string[] | null;
    family_acknowledged?: boolean | string | null;
  } | null;
  final_agent_variables?: {
    taken?: string | null;
    medicine?: string | string[] | null;
    side_effect?: boolean | string | null;
    wants_callback?: boolean | string | null;
    family_acknowledged?: boolean | string | null;
  } | null;
  interaction_transcript?: unknown;
};

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const signingSecret = process.env.SARVAM_WEBHOOK_SECRET ?? process.env.CALLING_WEBHOOK_SECRET;
  if (!signingSecret) return true;
  if (!signatureHeader) return false;
  const expectedHex = createHmac("sha256", signingSecret).update(rawBody, "utf8").digest("hex");
  const expectedB64 = createHmac("sha256", signingSecret).update(rawBody, "utf8").digest("base64");
  const actual = signatureHeader.replace(/^sha256=/i, "").trim();
  return secretEquals(actual, expectedHex) || secretEquals(actual, expectedB64);
}

export type WebhookOutcome =
  | { outcome: "unauthorized" }
  | { outcome: "not_found" }
  | { outcome: "duplicate" }
  | {
      outcome:
        | "recorded"
        | "check_back_scheduled"
        | "retry_scheduled"
        | "family_called"
        | "family_audio_sent"
        | "daily_limit_skipped"
        | "failed";
      followUpAttemptId?: string;
      shareUrl?: string;
    };

function secretEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function asBool(value: boolean | string | null | undefined): boolean {
  return value === true || value === "true";
}

function asText(value: string | string[] | null | undefined): string | null {
  if (Array.isArray(value)) {
    const joined = value.map((v) => v.trim()).filter(Boolean).join(", ");
    return joined || null;
  }
  return value?.trim() || null;
}

export async function processCallWebhook(
  secretParam: string | null,
  payload: WebhookPayload,
  now = new Date(),
  options: { signatureVerified?: boolean } = {},
): Promise<WebhookOutcome> {
  const { database } = getServices();
  const attempt = await database.findCallAttempt(payload.attempt_id);
  if (!attempt) return { outcome: "not_found" };
  const hasSigningSecret = Boolean(process.env.SARVAM_WEBHOOK_SECRET ?? process.env.CALLING_WEBHOOK_SECRET);
  if (!hasSigningSecret && (!secretParam || !secretEquals(secretParam, attempt.webhookSecret))) {
    return { outcome: "unauthorized" };
  }
  if (hasSigningSecret && options.signatureVerified === false) {
    return { outcome: "unauthorized" };
  }

  const terminalStatuses = new Set<CallAttemptStatus>(["connected", "no_answer", "busy", "failed"]);
  if (terminalStatuses.has(attempt.status) || attempt.processedAt !== null) {
    return { outcome: "duplicate" };
  }

  const outVars = payload.output_agent_variables ?? {};
  const finalVars = payload.final_agent_variables ?? {};
  const rawTook = outVars.took_medicine ?? undefined;
  const rawFinalTaken = finalVars.taken ?? undefined;
  const taken: CallTakenStatus | null =
    rawTook === "no_not_yet" || rawTook === "no" || rawFinalTaken === "no" || rawFinalTaken === "not_yet"
      ? "not_yet"
      : rawTook === "no_stopped" || rawTook === "stopped" || rawFinalTaken === "stopped"
        ? "stopped"
        : rawTook === "yes" || rawTook === "unknown"
          ? rawTook
          : rawFinalTaken === "yes" || rawFinalTaken === "unknown"
            ? rawFinalTaken
            : null;

  const sideEffect = asBool(outVars.mentions_side_effect) || asBool(finalVars.side_effect);
  const wantsCallback = asBool(finalVars.wants_callback);
  const medicine =
    asText(outVars.missed_medicines) ?? asText(outVars.medicine) ?? asText(finalVars.medicine);
  const explicitFamilyAck =
    outVars.family_acknowledged !== undefined
      ? asBool(outVars.family_acknowledged)
      : finalVars.family_acknowledged !== undefined
        ? asBool(finalVars.family_acknowledged)
        : undefined;
  const familyAcknowledged =
    attempt.kind === "family" ? (explicitFamilyAck ?? payload.status === "connected") : false;
  const needsWhatsapp =
    attempt.kind === "family" &&
    (payload.status === "no_answer" || payload.status === "busy" || payload.status === "failed");

  const claimed = await database.claimCallAttemptProcessing(attempt.attemptId, {
    status: payload.status,
    duration: payload.duration != null ? Math.round(payload.duration) : null,
    transcript: payload.interaction_transcript ?? null,
    variables: (payload.output_agent_variables ?? payload.final_agent_variables ?? null) as Record<string, unknown> | null,
    taken,
    medicine,
    sideEffect,
    wantsCallback,
    familyAcknowledged,
    needsWhatsapp,
    processedAt: now.toISOString(),
  });
  if (!claimed) return { outcome: "duplicate" };

  if (attempt.kind === "family") {
    if (needsWhatsapp) {
      console.warn(
        `calling: family fallback needs_whatsapp=true attempt_id=${attempt.attemptId} scan_id=${attempt.prescriptionId} status=${payload.status}`,
      );
      const share = await createShareLink(attempt.prescriptionId, null, null, attempt.userId ?? null).catch(
        () => null,
      );
      return {
        outcome: payload.status === "failed" ? "failed" : "recorded",
        ...(share ? { shareUrl: share.url } : {}),
      };
    }
    return { outcome: "recorded" };
  }

  if (payload.status === "failed") {
    return { outcome: "failed" };
  }

  const prescription = await database.findPrescription(attempt.prescriptionId);
  const consent = await database.findCallConsent(attempt.prescriptionId);
  if (!prescription) return { outcome: "recorded" };

  const userPhones = await getUserPhonesDecrypted(prescription.userId ?? null);
  const patientPhone = consent?.patientConsented && consent.patientPhoneEncrypted
    ? decryptPhone(consent.patientPhoneEncrypted)
    : userPhones.patientPhone ?? (process.env.DEMO_PHONE?.trim() || null);
  const familyPhone = consent?.familyConsented && consent.familyPhoneEncrypted
    ? decryptPhone(consent.familyPhoneEncrypted)
    : userPhones.familyPhone ?? (process.env.FAMILY_PHONE?.trim() || null);
  const tzOffset = consent?.timezoneOffsetMinutes ?? 330;

  if (payload.status === "no_answer" || payload.status === "busy") {
    if (attempt.retryCount === 0 && isCallingEnabled() && patientPhone) {
      const retry = await placeOutbound({
        prescription,
        phone: patientPhone,
        kind: "patient",
        retryCount: 1,
        agentVariables: {
          patient_name: prescription.person ?? "Patient",
          person: prescription.person ?? "Patient",
          medicines: prescription.medicines.map((m) => m.spokenSentence ?? "").join(" "),
          safety_line: prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language],
        },
      });
      if (!retry.disabled) return { outcome: "retry_scheduled", followUpAttemptId: retry.attemptId };
    }
    if (familyPhone) {
      const share = await createShareLink(prescription.id, null, null, attempt.userId ?? prescription.userId ?? null).catch(
        () => null,
      );
      return { outcome: "family_audio_sent", ...(share ? { shareUrl: share.url } : {}) };
    }
    return { outcome: "recorded" };
  }

  // Never escalate on unknown
  if (taken === "unknown") {
    if (attempt.retryCount === 0 && isCallingEnabled() && patientPhone) {
      const retry = await placeOutbound({
        prescription,
        phone: patientPhone,
        kind: "patient",
        retryCount: 1,
        agentVariables: {
          patient_name: prescription.person ?? "Patient",
          person: prescription.person ?? "Patient",
          medicines: prescription.medicines.map((m) => m.spokenSentence ?? "").join(" "),
          safety_line: prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language],
        },
      });
      if (!retry.disabled) return { outcome: "retry_scheduled", followUpAttemptId: retry.attemptId };
    }
    return { outcome: "recorded" };
  }

  const shouldEscalate =
    rawTook === "no" ||
    rawFinalTaken === "no" ||
    rawTook === "no_not_yet" ||
    rawTook === "no_stopped" ||
    rawTook === "stopped" ||
    taken === "stopped" ||
    sideEffect;

  if (!shouldEscalate) {
    return taken === "not_yet" ? { outcome: "check_back_scheduled" } : { outcome: "recorded" };
  }

  if (!familyPhone || !isCallingEnabled()) {
    return { outcome: "recorded" };
  }

  const exactMedicine =
    prescription.medicines.find((m) => m.name.value?.toLowerCase() === medicine?.toLowerCase())?.name.value ??
    medicine ??
    prescription.medicines[0]?.name.value ??
    "medicine";

  const dayKey = localDayKey(now, tzOffset);
  const { startIso, endIso } = localDayBoundsIso(now, tzOffset);
  if ((await database.countFamilyCallAttemptsBetween(prescription.id, startIso, endIso)) >= 5) {
    return { outcome: "daily_limit_skipped" };
  }

  const familyUserId = attempt.userId ?? prescription.userId ?? null;
  const [share, familyContext] = await Promise.all([
    createShareLink(prescription.id, null, null, familyUserId).catch(() => null),
    loadFamilyCallContext(familyUserId, prescription),
  ]);
  const escalationReason = sideEffect
    ? "side_effect"
    : rawTook === "no_not_yet" || taken === "not_yet"
      ? "no_not_yet"
      : "no_stopped";
  const baseReport = buildFactualFamilyMessage(prescription.person, exactMedicine, taken, sideEffect);
  const report = familyContext.contextSummary ? `${baseReport} ${familyContext.contextSummary}` : baseReport;

  const familyResult = await placeOutbound({
    prescription,
    phone: familyPhone,
    kind: "family",
    retryCount: 0,
    agentVariables: {
      escalation_reason: escalationReason,
      missed_medicines: exactMedicine,
      family_name: outVars.family_name ?? "Family",
      family_relation: outVars.family_relation ?? prescription.person ?? "Patient",
      audio_link: share ? `${webhookBaseUrl()}${share.url}` : "",
      report,
      safety_line: prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language],
      medicines: familyContext.medicines,
      refill_requests: familyContext.refill_requests,
      side_effects: familyContext.side_effects,
      appointments: familyContext.appointments,
      purchases: familyContext.purchases,
      readings: familyContext.readings,
      patient_requests: familyContext.patient_requests,
      patient_refill_request: familyContext.contextSummary || "none",
      recent_calls: familyContext.recent_calls,
      recent_questions: familyContext.recent_questions,
      memory_notes: familyContext.memory_notes,
      reminder_times: familyContext.reminder_times,
      last_reading: familyContext.last_reading,
      full_context: familyContext.full_context,
    },
  });

  if (familyResult.disabled) return { outcome: "recorded" };
  await database.recordDailyFamilyAlert(prescription.id, "__scan_daily__", dayKey);
  await database.recordDailyFamilyAlert(prescription.id, exactMedicine, dayKey);
  return { outcome: "family_called", followUpAttemptId: familyResult.attemptId };
}

export type InboundCallInput = {
  scanId?: string;
  prescriptionSecret?: string;
  callerPhone?: string;
  patientName?: string;
};

export type InboundCallOutcome =
  | {
      outcome: "ok";
      agent_variables: {
        patient_name: string;
        language: string;
        medicines: string;
        safety_line: string;
        reminder_times: string;
        last_reading: string;
      };
    }
  | { outcome: "unauthorized" | "no_consent" | "not_found" };

/**
 * Resolve an inbound Sarvam Voice Agent webhook into read-only `agent_variables`
 * containing the prescription's explanation sentences and safety line (R9.4, R9.5, R9.11, P3).
 */
export async function resolveInboundCall(
  input: InboundCallInput,
  options: { signatureVerified?: boolean } = {},
): Promise<InboundCallOutcome> {
  const hasSigningSecret = Boolean(process.env.SARVAM_WEBHOOK_SECRET ?? process.env.CALLING_WEBHOOK_SECRET);
  if (hasSigningSecret && options.signatureVerified === false) {
    return { outcome: "unauthorized" };
  }
  if (!hasSigningSecret && !input.prescriptionSecret) {
    return { outcome: "unauthorized" };
  }

  const { database } = getServices();
  if (!input.scanId) return { outcome: "not_found" };

  const prescription = await database.findPrescription(input.scanId);
  if (!prescription) return { outcome: "not_found" };

  if (!hasSigningSecret && (!input.prescriptionSecret || !secretMatches(input.prescriptionSecret, prescription.secretHash))) {
    return { outcome: "unauthorized" };
  }

  const consent = await database.findCallConsent(prescription.id);
  const hasConsent = Boolean(consent && (consent.patientConsented || consent.familyConsented));
  if (!hasConsent) {
    return { outcome: "no_consent" };
  }

  if (input.callerPhone) {
    const normalizedCaller = normalizePhone(input.callerPhone);
    const allowedPhones = [
      consent?.patientConsented && consent.patientPhoneEncrypted ? decryptPhone(consent.patientPhoneEncrypted) : null,
      consent?.familyConsented && consent.familyPhoneEncrypted ? decryptPhone(consent.familyPhoneEncrypted) : null,
    ].filter((p): p is string => Boolean(p));
    if (!normalizedCaller || (allowedPhones.length > 0 && !allowedPhones.includes(normalizedCaller))) {
      return { outcome: "unauthorized" };
    }
  }

  if (input.patientName && prescription.person) {
    if (prescription.person.trim().toLowerCase() !== input.patientName.trim().toLowerCase()) {
      return { outcome: "not_found" };
    }
  }

  const [{ medicinesText }, memory] = await Promise.all([
    enrichMedicinesForCall(
      prescription.medicines,
      prescription.language,
      { userId: prescription.userId ?? null, scanId: prescription.id },
    ),
    loadCallMemory(prescription.userId ?? null, prescription.id),
  ]);
  const safetyLine = prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language];

  return {
    outcome: "ok",
    agent_variables: {
      patient_name: prescription.person ?? "Patient",
      language: LANGUAGE_NAME[prescription.language],
      medicines: medicinesText,
      safety_line: safetyLine,
      reminder_times: memory.reminder_times,
      last_reading: memory.last_reading,
    },
  };
}

const DAY_MS = 86_400_000;

/**
 * How long reminder calls go on: the days on the paper, counted from the scan. A
 * paper that gives none has them for one day, as no one said when to stop.
 */
export function reminderPeriod({ createdAt, medicines }: Pick<SavedPrescription, "createdAt" | "medicines">): {
  days: number | null;
  endsAt: string;
} {
  const written = medicines.flatMap(({ days }) => (days.value !== null && days.value > 0 ? [days.value] : []));
  const days = written.length > 0 ? Math.max(...written) : null;
  return { days, endsAt: new Date(Date.parse(createdAt) + (days ?? 1) * DAY_MS).toISOString() };
}

/** `savedEnd` is missing on reminders saved before every one was given an end. */
async function remindersHaveEnded(prescriptionId: string, savedEnd: string | null, now: Date): Promise<boolean> {
  if (savedEnd) return now.getTime() >= Date.parse(savedEnd);
  const prescription = await getServices().database.findPrescription(prescriptionId);
  return !prescription || now.getTime() >= Date.parse(reminderPeriod(prescription).endsAt);
}

/** Step 9B: triggers scheduled daily patient calls matching the current local HH:MM. */
export async function ensurePrescriptionReminders(
  prescription: SavedPrescription,
  userId: string,
): Promise<import("./types").ReminderRecord[]> {
  const database = getServices().database;
  const existing = await database.getRemindersForScan(prescription.id, userId);
  if (existing.length > 0) return existing;

  const dailyTimes = buildDoseTimeline(prescription.medicines).dailyTimes;
  if (dailyTimes.length === 0) return [];

  const created: import("./types").ReminderRecord[] = [];
  for (const timeOfDay of dailyTimes) {
    if (!TIME_HHMM.test(timeOfDay)) continue;
    created.push(
      await database.upsertReminder({
        userId,
        scanId: prescription.id,
        timeOfDay,
        timezone: "Asia/Kolkata",
        ...reminderPeriod(prescription),
        enabled: true,
      }),
    );
  }
  return created;
}

function localClockInZone(now: Date, timeZone: string): {
  minutesOfDay: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hour = get("hour") % 24;
  const minute = get("minute");
  return { minutesOfDay: hour * 60 + minute };
}

function isWithinFiveMinutes(localMinutes: number, targetTime: string): boolean {
  const [h, m] = targetTime.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return false;
  const targetMinutes = h * 60 + m;
  const diff = Math.abs(localMinutes - targetMinutes);
  return diff <= 5 || 1440 - diff <= 5;
}

export async function runReminderCron(now = new Date()): Promise<{
  checked: number;
  placed: number;
  skipped: number;
}> {
  const database = getServices().database;
  const reminders = await database.listEnabledReminders();
  let placed = 0;
  let skipped = 0;

  for (const reminder of reminders) {
    const { minutesOfDay } = localClockInZone(now, reminder.timezone || "Asia/Kolkata");
    if (!isWithinFiveMinutes(minutesOfDay, reminder.timeOfDay)) {
      skipped += 1;
      continue;
    }
    const slotWindowStart = new Date(now.getTime() - 15 * 60 * 1_000).toISOString();
    const slotWindowEnd = new Date(now.getTime() + 15 * 60 * 1_000).toISOString();
    const alreadyCalledForSlot = await database.hasPatientCallAttemptBetween(
      reminder.scanId,
      slotWindowStart,
      slotWindowEnd,
    );
    if (alreadyCalledForSlot) {
      skipped += 1;
      continue;
    }
    try {
      if (await remindersHaveEnded(reminder.scanId, reminder.endsAt, now)) {
        skipped += 1;
        continue;
      }
      const res = await placePatientCall(reminder.scanId, null, { now, userId: reminder.userId });
      if (res && !("disabled" in res)) placed += 1;
      else skipped += 1;
    } catch {
      skipped += 1;
    }
  }

  return { checked: reminders.length, placed, skipped };
}

export async function runScheduledCalls(now = new Date()): Promise<{ triggered: number }> {
  if (!isCallingEnabled()) return { triggered: 0 };
  const { database } = getServices();
  const consents = await database.listCallConsentsWithSchedules();
  let triggered = 0;

  for (const consent of consents) {
    if (!consent.patientConsented || !consent.patientPhoneEncrypted) continue;
    const currentHm = localTimeKey(now, consent.timezoneOffsetMinutes);
    if (!consent.dailyTimes.includes(currentHm)) continue;

    const prescription = await database.findPrescription(consent.prescriptionId);
    if (!prescription || prescription.status !== "ready") continue;
    if (now.getTime() >= Date.parse(reminderPeriod(prescription).endsAt)) continue;

    const res = await placeOutbound({
      prescription,
      phone: decryptPhone(consent.patientPhoneEncrypted),
      kind: "patient",
      retryCount: 0,
      agentVariables: {
        patient_name: prescription.person ?? "Patient",
        person: prescription.person ?? "Patient",
        medicines: prescription.medicines.map((m) => m.spokenSentence ?? "").join(" "),
        safety_line: prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language],
      },
    });
    if (!res.disabled) triggered += 1;
  }

  return { triggered };
}
