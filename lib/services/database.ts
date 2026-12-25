import "server-only";
import { z } from "zod";
import type { CallAttemptRecord, CallConsentRecord } from "@/lib/calls/types";
import { createAdminClient } from "@/lib/db";
import { savedPrescriptionSchema, shareLinkSchema, type SavedPrescription } from "@/lib/records";
import { scanWorkflowStateSchema, type ScanWorkflowRecord } from "@/lib/scan/types";
import { PING_TIMEOUT_MS } from "./timeouts";
import type { ConversationRecord, DatabaseService, NewScanTurn, ScanTurnRecord, SessionRecord, UserPrefs } from "./types";

const DATABASE_TIMEOUT_MS = 5_000;
// Anything else is not an id we made, and Postgres would reject the query.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = Record<string, unknown>;

// Column names are the record's keys in snake case. Only the top level is
// renamed: the {value, state} objects inside are stored as they are.
const renameKeys = (record: object, rename: (key: string) => string): Row =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [rename(key), value]));
const toRow = (record: object) =>
  renameKeys(record, (key) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
const camelKeys = (row: Row) =>
  renameKeys(row, (key) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()));

const omit = (row: Row, ...keys: string[]): Row =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));

const MISSING_SCHEMA_CODES = new Set<string | number>(["42P01", "42703", "PGRST204", "PGRST205", 404]);

export function isMissingSchemaError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return MISSING_SCHEMA_CODES.has((error as { code: string | number }).code);
}

/** P4: the database's message can quote the data, so only its code travels on. */
function check(operation: string, { error, status }: { error: { code?: string } | null; status: number }) {
  if (!error) return;
  throw Object.assign(new Error(`database ${operation} failed`), { code: error.code || status });
}

/** What the database sends back is checked, never assumed. P4: nothing of it is quoted. */
function parse<T extends z.ZodType>(operation: string, schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw Object.assign(new Error(`database ${operation} failed`), { code: "unexpected_shape" });
}

// Milliseconds until a rate limit slot frees up; 0 means one was taken.
const waitSchema = z.number().int().nonnegative();
const rowSchema = z.record(z.string(), z.unknown());
const prescriptionRowSchema = z.looseObject({
  medicines: z.array(rowSchema),
  messages: z.array(rowSchema),
});

// The schemas drop the columns that only join and order the rows.
function toSavedPrescription(data: unknown): SavedPrescription {
  const row = parse("find prescription", prescriptionRowSchema, data);
  return parse("find prescription", savedPrescriptionSchema, {
    ...camelKeys(row),
    medicines: row.medicines.map(camelKeys),
    messages: row.messages.map(camelKeys),
  });
}

export const supabaseDatabase: DatabaseService = {
  async ping() {
    check("ping", await createAdminClient().rpc("ping").abortSignal(AbortSignal.timeout(PING_TIMEOUT_MS)));
  },

  async takeRateLimit({ key, limit, windowSeconds }) {
    const { data, error, status } = await createAdminClient()
      .rpc("take_rate_limit", { p_key: key, p_limit: limit, p_window_seconds: windowSeconds })
      .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
    check("rate limit", { error, status });
    const waitMs = parse("rate limit", waitSchema, data);
    return waitMs === 0 ? { allowed: true } : { allowed: false, retryAfterMs: waitMs };
  },

  async savePrescription(prescription) {
    const { medicines } = prescription;
    check(
      "save prescription",
      await createAdminClient().rpc("save_prescription", {
        // A record read earlier may be passed back; messages are saved only by addMessage.
        p_prescription: omit(toRow(prescription), "medicines", "messages"),
        p_medicines: medicines.map((medicine, position) => ({
          ...toRow(medicine),
          prescription_id: prescription.id,
          position,
        })),
      }),
    );
  },

  async findPrescription(id) {
    if (!UUID.test(id)) return null;
    const result = await createAdminClient()
      .from("prescriptions")
      .select("*, medicines(*), messages(*)")
      .eq("id", id)
      .order("position", { referencedTable: "medicines" })
      .order("id", { referencedTable: "messages" })
      .maybeSingle();
    check("find prescription", result);
    return result.data ? toSavedPrescription(result.data) : null;
  },

  async deletePrescription(id) {
    check("delete prescription", await createAdminClient().from("prescriptions").delete().eq("id", id));
  },

  async createScanWorkflow(workflow: ScanWorkflowRecord) {
    check(
      "create scan workflow",
      await createAdminClient().from("scan_workflows").insert({
        prescription_id: workflow.prescriptionId,
        state: workflow.state,
      }),
    );
  },

  async findScanWorkflow(id) {
    const result = await createAdminClient()
      .from("scan_workflows")
      .select("state")
      .eq("prescription_id", id)
      .maybeSingle();
    check("find scan workflow", result);
    if (!result.data) return null;
    const state = scanWorkflowStateSchema.safeParse(result.data.state);
    if (!state.success) throw Object.assign(new Error("database find scan workflow failed"), { code: "unexpected_shape" });
    return { prescriptionId: id, state: state.data };
  },

  async claimSpeechCache({ key, path, leaseToken, leaseSeconds }) {
    const result = await createAdminClient().rpc("claim_speech_cache", {
      p_cache_key: key,
      p_storage_path: path,
      p_lease_token: leaseToken,
      p_lease_seconds: leaseSeconds,
    });
    check("claim speech cache", result);
    return parse("claim speech cache", z.enum(["claimed", "pending", "ready"]), result.data);
  },

  async completeSpeechCache(key, leaseToken) {
    const result = await createAdminClient().rpc("complete_speech_cache", {
      p_cache_key: key,
      p_lease_token: leaseToken,
    });
    check("complete speech cache", result);
    return parse("complete speech cache", z.boolean(), result.data);
  },

  async releaseSpeechCache(key, leaseToken) {
    check(
      "release speech cache",
      await createAdminClient().rpc("release_speech_cache", {
        p_cache_key: key,
        p_lease_token: leaseToken,
      }),
    );
  },

  async claimScanStep(id, leaseToken, leaseSeconds) {
    const result = await createAdminClient().rpc("claim_scan_step", {
      p_prescription_id: id,
      p_lease_token: leaseToken,
      p_lease_seconds: leaseSeconds,
    });
    check("claim scan step", result);
    return parse("claim scan step", z.boolean(), result.data);
  },

  async finishScanStep(id, leaseToken, state, prescription) {
    const medicines = prescription.medicines.map((medicine, position) => ({
      ...toRow(medicine),
      prescription_id: prescription.id,
      position,
    }));
    const result = await createAdminClient().rpc("finish_scan_step", {
      p_prescription_id: id,
      p_lease_token: leaseToken,
      p_state: state,
      p_prescription: omit(toRow(prescription), "medicines", "messages"),
      p_medicines: medicines,
    });
    check("finish scan step", result);
    return parse("finish scan step", z.boolean(), result.data);
  },

  async addMessage(prescriptionId, message) {
    check(
      "add message",
      await createAdminClient()
        .from("messages")
        .insert({ ...toRow(message), prescription_id: prescriptionId }),
    );
  },

  async saveShareLink(link) {
    check("save share link", await createAdminClient().from("share_links").insert(toRow(link)));
  },

  async findShareLink(token) {
    const result = await createAdminClient()
      .from("share_links")
      .select("*")
      .eq("token", token)
      .maybeSingle();
    check("find share link", result);
    if (!result.data) return null;
    return parse("find share link", shareLinkSchema, camelKeys(result.data));
  },

  async deleteShareLinks(prescriptionId) {
    const result = await createAdminClient()
      .from("share_links")
      .delete()
      .eq("prescription_id", prescriptionId)
      .select("audio_path");
    check("delete share links", result);
    return (result.data ?? []).map((row) => row.audio_path as string);
  },

  async purgeExpired(now = new Date()) {
    const client = createAdminClient();
    const prescriptionCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const shareCutoff = now.toISOString();
    const storagePaths = new Set<string>();

    const expiredPrescriptions = await client
      .from("prescriptions")
      .select("id, photo_path, medicines, messages(clip_path), share_links(audio_path)")
      .lte("created_at", prescriptionCutoff);
    check("list expired prescriptions", expiredPrescriptions);

    const prescriptionIds: string[] = [];
    for (const row of expiredPrescriptions.data ?? []) {
      prescriptionIds.push(row.id as string);
      if (typeof row.photo_path === "string") storagePaths.add(row.photo_path);
      if (Array.isArray(row.medicines)) {
        for (const med of row.medicines as Array<{ clipPath?: string | null }>) {
          if (med?.clipPath) storagePaths.add(med.clipPath);
        }
      }
      if (Array.isArray(row.messages)) {
        for (const msg of row.messages as Array<{ clip_path?: string | null }>) {
          if (msg?.clip_path) storagePaths.add(msg.clip_path);
        }
      }
      if (Array.isArray(row.share_links)) {
        for (const link of row.share_links as Array<{ audio_path?: string | null }>) {
          if (link?.audio_path) storagePaths.add(link.audio_path);
        }
      }
    }

    if (prescriptionIds.length > 0) {
      check("delete expired prescriptions", await client.from("prescriptions").delete().in("id", prescriptionIds));
    }

    const expiredLinks = await client
      .from("share_links")
      .select("token, audio_path")
      .lte("expires_at", shareCutoff);
    check("list expired share links", expiredLinks);

    const linkTokens = (expiredLinks.data ?? []).map((row) => {
      if (typeof row.audio_path === "string") storagePaths.add(row.audio_path);
      return row.token as string;
    });
    if (linkTokens.length > 0) {
      check("delete expired share links", await client.from("share_links").delete().in("token", linkTokens));
    }

    return {
      deletedPrescriptions: prescriptionIds.length,
      deletedShareLinks: linkTokens.length,
      storagePaths: [...storagePaths],
    };
  },

  async saveCallConsent(consent) {
    check(
      "save call consent",
      await createAdminClient().from("call_consents").upsert(toRow(consent)),
    );
  },

  async findCallConsent(prescriptionId) {
    const result = await createAdminClient()
      .from("call_consents")
      .select("*")
      .eq("prescription_id", prescriptionId)
      .maybeSingle();
    check("find call consent", result);
    return result.data ? (camelKeys(result.data) as CallConsentRecord) : null;
  },

  async listCallConsentsWithSchedules() {
    const result = await createAdminClient()
      .from("call_consents")
      .select("*")
      .eq("patient_consented", true);
    check("list call consents", result);
    return (result.data ?? [])
      .map((row) => camelKeys(row) as CallConsentRecord)
      .filter((consent) => consent.dailyTimes.length > 0);
  },

  async saveCallAttempt(attempt) {
    check(
      "save call attempt",
      await createAdminClient().from("call_attempts").insert(toRow(attempt)),
    );
  },

  async findCallAttempt(attemptId) {
    const result = await createAdminClient()
      .from("call_attempts")
      .select("*")
      .eq("attempt_id", attemptId)
      .maybeSingle();
    check("find call attempt", result);
    return result.data ? (camelKeys(result.data) as CallAttemptRecord) : null;
  },

  async claimCallAttemptProcessing(attemptId, patch) {
    const processedAt = patch.processedAt ?? new Date().toISOString();
    const result = await createAdminClient()
      .from("call_attempts")
      .update({ ...toRow(patch), processed_at: processedAt })
      .eq("attempt_id", attemptId)
      .is("processed_at", null)
      .select("attempt_id");
    check("claim call attempt", result);
    return (result.data?.length ?? 0) > 0;
  },

  async hasDailyFamilyAlert(prescriptionId, medicine, dayKey) {
    const result = await createAdminClient()
      .from("daily_family_alerts")
      .select("prescription_id")
      .eq("prescription_id", prescriptionId)
      .eq("medicine", medicine.toLowerCase())
      .eq("day_key", dayKey)
      .maybeSingle();
    check("check daily family alert", result);
    return Boolean(result.data);
  },

  async recordDailyFamilyAlert(prescriptionId, medicine, dayKey) {
    check(
      "record daily family alert",
      await createAdminClient().from("daily_family_alerts").upsert({
        prescription_id: prescriptionId,
        medicine: medicine.toLowerCase(),
        day_key: dayKey,
      }),
    );
  },

  async saveScanTurn(turn: NewScanTurn) {
    const result = await createAdminClient()
      .from("scan_turns")
      .insert(toRow(turn))
      .select("*")
      .single();
    check("save scan turn", result);
    return camelKeys(result.data) as ScanTurnRecord;
  },

  async listScanTurns(scanId: string) {
    const result = await createAdminClient()
      .from("scan_turns")
      .select("*")
      .eq("scan_id", scanId)
      .order("created_at", { ascending: true });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("list scan turns", result);
    return (result.data ?? []).map((row) => camelKeys(row) as ScanTurnRecord);
  },

  async hasFamilyCallAttemptBetween(prescriptionId, startIso, endIso) {
    const result = await createAdminClient()
      .from("call_attempts")
      .select("attempt_id")
      .eq("prescription_id", prescriptionId)
      .eq("kind", "family")
      .gte("created_at", startIso)
      .lt("created_at", endIso)
      .limit(1);
    check("check family call attempt cooldown", result);
    return (result.data?.length ?? 0) > 0;
  },

  async createSession(id) {
    const sessionId = id && UUID.test(id) ? id : undefined;
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const query = sessionId
      ? createAdminClient().from("sessions").upsert({ id: sessionId, expires_at: expiresAt }, { onConflict: "id" })
      : createAdminClient().from("sessions").insert({ expires_at: expiresAt });
    const result = await query.select("*").single();
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) {
      return {
        id: sessionId ?? crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        expiresAt,
      };
    }
    check("create session", result);
    return camelKeys(result.data) as SessionRecord;
  },

  async findSession(id) {
    if (!UUID.test(id)) return null;
    const result = await createAdminClient()
      .from("sessions")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return null;
    check("find session", result);
    return result.data ? (camelKeys(result.data) as SessionRecord) : null;
  },

  async getUserPrefs(sessionId) {
    if (!UUID.test(sessionId)) return null;
    const result = await createAdminClient()
      .from("user_prefs")
      .select("language, answer_mode, speed, text_size")
      .eq("session_id", sessionId)
      .maybeSingle();
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return null;
    check("get user prefs", result);
    return result.data ? (camelKeys(result.data) as UserPrefs) : null;
  },

  async saveUserPrefs(sessionId, patch) {
    const existing = await this.getUserPrefs(sessionId);
    const next: UserPrefs = {
      language: patch.language ?? existing?.language ?? "en-IN",
      answerMode: patch.answerMode ?? existing?.answerMode ?? "voice",
      speed: patch.speed ?? existing?.speed ?? "normal",
      textSize: patch.textSize ?? existing?.textSize ?? "medium",
    };
    const result = await createAdminClient()
      .from("user_prefs")
      .upsert(
        {
          session_id: sessionId,
          language: next.language,
          answer_mode: next.answerMode,
          speed: next.speed,
          text_size: next.textSize,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "session_id" },
      )
      .select("language, answer_mode, speed, text_size")
      .single();
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return next;
    check("save user prefs", result);
    return result.data ? (camelKeys(result.data) as UserPrefs) : next;
  },

  async createConversation(id, sessionId) {
    const validId = id && UUID.test(id) ? id : undefined;
    const validSession = sessionId && UUID.test(sessionId) ? sessionId : undefined;
    const runQuery = (convId: string | undefined, sessId: string | undefined) => {
      const client = createAdminClient().from("conversations");
      if (convId && sessId) return client.upsert({ id: convId, session_id: sessId }, { onConflict: "id" }).select("*").single();
      if (convId) return client.upsert({ id: convId }, { onConflict: "id" }).select("*").single();
      if (sessId) return client.insert({ session_id: sessId }).select("*").single();
      return client.insert({}).select("*").single();
    };
    let result = await runQuery(validId, validSession);
    // Fall back if the session_id column migration has not been applied yet.
    if (validSession && result.error && isMissingSchemaError({ code: result.error.code || result.status })) {
      result = await runQuery(validId, undefined);
    }
    check("create conversation", result);
    return camelKeys(result.data) as ConversationRecord;
  },

  async findConversation(id) {
    if (!UUID.test(id)) return null;
    const result = await createAdminClient()
      .from("conversations")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return null;
    check("find conversation", result);
    return result.data ? (camelKeys(result.data) as ConversationRecord) : null;
  },

  async listConversationsBySession(sessionId) {
    if (!UUID.test(sessionId)) return [];
    const result = await createAdminClient()
      .from("conversations")
      .select("*")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("list conversations by session", result);
    return (result.data ?? []).map((row) => camelKeys(row) as ConversationRecord);
  },

  async listConversationScans(conversationId) {
    if (!UUID.test(conversationId)) return [];
    const result = await createAdminClient()
      .from("prescriptions")
      .select("*, medicines(*), messages(*)")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .order("position", { referencedTable: "medicines" })
      .order("id", { referencedTable: "messages" });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("list conversation scans", result);
    return (result.data ?? []).map(toSavedPrescription);
  },
};
