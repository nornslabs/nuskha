import { randomBytes, timingSafeEqual } from "node:crypto";
import { secretMatches } from "@/lib/access";
import { SAFETY_LINE_BY_LANGUAGE } from "@/lib/explain/copy";
import type { Language, SavedPrescription } from "@/lib/records";
import { placeSarvamOutboundCall } from "@/lib/sarvam/voice-agents";
import { getServices } from "@/lib/services";
import { createShareLink } from "@/lib/share/workflow";
import { decryptPhone, encryptPhone, maskEncryptedPhone, normalizePhone } from "./crypto";
import type { CallAttemptStatus, CallConsentRecord, CallTakenStatus } from "./types";

const TIME_HHMM = /^(?:0[89]|1\d|20):[0-5]\d$/;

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
      | "outside_hours"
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
  return process.env.CALLING_ENABLED !== "0";
}

function localDate(now: Date, offsetMinutes: number): Date {
  return new Date(now.getTime() + offsetMinutes * 60_000);
}

export function isWithinCallingHours(now = new Date(), offsetMinutes = 330): boolean {
  const hour = localDate(now, offsetMinutes).getUTCHours();
  return hour >= 8 && hour < 21;
}

export function localDayKey(now = new Date(), offsetMinutes = 330): string {
  return localDate(now, offsetMinutes).toISOString().slice(0, 10);
}

export function localTimeKey(now = new Date(), offsetMinutes = 330): string {
  return localDate(now, offsetMinutes).toISOString().slice(11, 16);
}

async function authorizedPrescription(id: string, secret: string | null): Promise<SavedPrescription | null> {
  const prescription = await getServices().database.findPrescription(id);
  if (!prescription || !secret || !secretMatches(secret, prescription.secretHash)) return null;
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

export async function getConsentSummary(id: string, secret: string | null): Promise<ConsentSummary | null> {
  const prescription = await authorizedPrescription(id, secret);
  if (!prescription) return null;
  const consent = await getServices().database.findCallConsent(id);
  return {
    callingEnabled: isCallingEnabled(),
    patientPhoneMasked: maskEncryptedPhone(consent?.patientPhoneEncrypted ?? null),
    patientConsented: consent?.patientConsented ?? false,
    familyPhoneMasked: maskEncryptedPhone(consent?.familyPhoneEncrypted ?? null),
    familyConsented: consent?.familyConsented ?? false,
    dailyTimes: consent?.dailyTimes ?? [],
    timezoneOffsetMinutes: consent?.timezoneOffsetMinutes ?? 330,
  };
}

export async function saveConsent(
  id: string,
  secret: string | null,
  input: ConsentInput,
): Promise<ConsentSummary | null> {
  const prescription = await authorizedPrescription(id, secret);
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

  const dailyTimes = input.dailyTimes ?? existing?.dailyTimes ?? [];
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

async function placeOutbound(input: {
  prescription: SavedPrescription;
  phoneEncrypted: string;
  kind: "patient" | "family";
  retryCount: number;
  agentVariables: Record<string, string>;
  now: Date;
}): Promise<string> {
  const webhookSecret = randomBytes(18).toString("base64url");
  const webhookUrl = `${webhookBaseUrl()}/api/calls/webhook?secret=${encodeURIComponent(webhookSecret)}`;
  const { attempt_id } = await placeSarvamOutboundCall({
    userPhoneNumber: decryptPhone(input.phoneEncrypted),
    languageName: LANGUAGE_NAME[input.prescription.language],
    agentVariables: input.agentVariables,
    webhookUrl,
    metadata: {
      prescriptionId: input.prescription.id,
      kind: input.kind,
    },
  });

  await getServices().database.saveCallAttempt({
    attemptId: attempt_id,
    prescriptionId: input.prescription.id,
    kind: input.kind,
    webhookSecret,
    retryCount: input.retryCount,
    status: "pending",
    taken: null,
    medicine: null,
    sideEffect: false,
    wantsCallback: false,
    scheduledFor: null,
    createdAt: input.now.toISOString(),
    processedAt: null,
  });

  return attempt_id;
}

export async function placePatientCall(
  id: string,
  secret: string | null,
  options: { now?: Date; retryCount?: number } = {},
): Promise<{ attemptId: string } | null> {
  if (!isCallingEnabled()) throw new CallWorkflowError("calling_disabled");
  const prescription = await authorizedPrescription(id, secret);
  if (!prescription) return null;

  const consent = await getServices().database.findCallConsent(id);
  if (!consent?.patientConsented || !consent.patientPhoneEncrypted) {
    throw new CallWorkflowError("no_consent");
  }

  const now = options.now ?? new Date();
  if (!isWithinCallingHours(now, consent.timezoneOffsetMinutes)) {
    throw new CallWorkflowError("outside_hours");
  }

  const medicineSentences = prescription.medicines
    .map((m) => m.spokenSentence ?? `${m.name.value ?? "Medicine"}: please confirm with your pharmacist.`)
    .join(" ");
  const safetyLine = prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language];

  const attemptId = await placeOutbound({
    prescription,
    phoneEncrypted: consent.patientPhoneEncrypted,
    kind: "patient",
    retryCount: options.retryCount ?? 0,
    agentVariables: {
      person: prescription.person ?? "Patient",
      medicines: medicineSentences,
      safety_line: safetyLine,
    },
    now,
  });

  return { attemptId };
}

export type WebhookPayload = {
  attempt_id: string;
  status: Exclude<CallAttemptStatus, "pending">;
  failure_reason?: string | null;
  final_agent_variables?: {
    taken?: CallTakenStatus;
    medicine?: string;
    side_effect?: boolean | string;
    wants_callback?: boolean | string;
  };
  /** Ignored and never stored (R9.12). */
  interaction_transcript?: unknown;
};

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

function asBool(value: boolean | string | undefined): boolean {
  return value === true || value === "true";
}

export async function processCallWebhook(
  secretParam: string | null,
  payload: WebhookPayload,
  now = new Date(),
): Promise<WebhookOutcome> {
  const { database } = getServices();
  const attempt = await database.findCallAttempt(payload.attempt_id);
  if (!attempt) return { outcome: "not_found" };
  if (!secretParam || !secretEquals(secretParam, attempt.webhookSecret)) {
    return { outcome: "unauthorized" };
  }

  const vars = payload.final_agent_variables ?? {};
  const taken: CallTakenStatus | null = vars.taken ?? null;
  const sideEffect = asBool(vars.side_effect);
  const wantsCallback = asBool(vars.wants_callback);
  const medicine = vars.medicine?.trim() || null;

  const claimed = await database.claimCallAttemptProcessing(attempt.attemptId, {
    status: payload.status,
    taken,
    medicine,
    sideEffect,
    wantsCallback,
    processedAt: now.toISOString(),
  });
  if (!claimed) return { outcome: "duplicate" };

  if (attempt.kind === "family" || payload.status === "failed") {
    return { outcome: payload.status === "failed" ? "failed" : "recorded" };
  }

  const prescription = await database.findPrescription(attempt.prescriptionId);
  const consent = await database.findCallConsent(attempt.prescriptionId);
  if (!prescription || !consent) return { outcome: "recorded" };

  if (payload.status === "no_answer" || payload.status === "busy") {
    if (attempt.retryCount === 0 && isCallingEnabled() && consent.patientConsented && consent.patientPhoneEncrypted) {
      const retryId = await placeOutbound({
        prescription,
        phoneEncrypted: consent.patientPhoneEncrypted,
        kind: "patient",
        retryCount: 1,
        agentVariables: {
          person: prescription.person ?? "Patient",
          medicines: prescription.medicines.map((m) => m.spokenSentence ?? "").join(" "),
          safety_line: prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language],
        },
        now,
      });
      return { outcome: "retry_scheduled", followUpAttemptId: retryId };
    }
    if (consent.familyConsented) {
      // R9.3: unanswered after retry -> generate family audio link.
      const share = await createShareLink(prescription.id, null).catch(() => null);
      return { outcome: "family_audio_sent", ...(share ? { shareUrl: share.url } : {}) };
    }
    return { outcome: "recorded" };
  }

  // Connected call outcomes
  if (taken === "unknown") {
    if (attempt.retryCount === 0 && isCallingEnabled() && consent.patientConsented && consent.patientPhoneEncrypted) {
      const retryId = await placeOutbound({
        prescription,
        phoneEncrypted: consent.patientPhoneEncrypted,
        kind: "patient",
        retryCount: 1,
        agentVariables: {
          person: prescription.person ?? "Patient",
          medicines: prescription.medicines.map((m) => m.spokenSentence ?? "").join(" "),
          safety_line: prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language],
        },
        now,
      });
      return { outcome: "retry_scheduled", followUpAttemptId: retryId };
    }
    return { outcome: "recorded" };
  }

  if (taken === "not_yet" && attempt.retryCount === 0 && !sideEffect) {
    return { outcome: "check_back_scheduled" };
  }

  const shouldAlertFamily = taken === "stopped" || sideEffect || (taken === "not_yet" && attempt.retryCount > 0);
  if (!shouldAlertFamily) {
    return { outcome: "recorded" };
  }

  if (!consent.familyConsented || !consent.familyPhoneEncrypted || !isCallingEnabled()) {
    return { outcome: "recorded" };
  }

  const exactMedicine =
    prescription.medicines.find((m) => m.name.value?.toLowerCase() === medicine?.toLowerCase())?.name.value ??
    medicine ??
    prescription.medicines[0]?.name.value ??
    "medicine";

  const dayKey = localDayKey(now, consent.timezoneOffsetMinutes);
  if (await database.hasDailyFamilyAlert(prescription.id, exactMedicine, dayKey)) {
    return { outcome: "daily_limit_skipped" };
  }

  await database.recordDailyFamilyAlert(prescription.id, exactMedicine, dayKey);
  const familyAttemptId = await placeOutbound({
    prescription,
    phoneEncrypted: consent.familyPhoneEncrypted,
    kind: "family",
    retryCount: 0,
    agentVariables: {
      report: buildFactualFamilyMessage(prescription.person, exactMedicine, taken, sideEffect),
      safety_line: prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language],
    },
    now,
  });

  return { outcome: "family_called", followUpAttemptId: familyAttemptId };
}

/** Step 9B: triggers scheduled daily patient calls matching the current local HH:MM. */
export async function runScheduledCalls(now = new Date()): Promise<{ triggered: number }> {
  if (!isCallingEnabled()) return { triggered: 0 };
  const { database } = getServices();
  const consents = await database.listCallConsentsWithSchedules();
  let triggered = 0;

  for (const consent of consents) {
    if (!consent.patientConsented || !consent.patientPhoneEncrypted) continue;
    if (!isWithinCallingHours(now, consent.timezoneOffsetMinutes)) continue;
    const currentHm = localTimeKey(now, consent.timezoneOffsetMinutes);
    if (!consent.dailyTimes.includes(currentHm)) continue;

    const prescription = await database.findPrescription(consent.prescriptionId);
    if (!prescription || prescription.status !== "ready") continue;

    await placeOutbound({
      prescription,
      phoneEncrypted: consent.patientPhoneEncrypted,
      kind: "patient",
      retryCount: 0,
      agentVariables: {
        person: prescription.person ?? "Patient",
        medicines: prescription.medicines.map((m) => m.spokenSentence ?? "").join(" "),
        safety_line: prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language],
      },
      now,
    });
    triggered += 1;
  }

  return { triggered };
}
