import "server-only";
import { z } from "zod";
import type { CallAttemptRecord, CallConsentRecord, ReminderRecord } from "@/lib/calls/types";
import { createAdminClient } from "@/lib/db";
import { savedPrescriptionSchema, shareLinkSchema, type Prescription, type SavedPrescription } from "@/lib/records";
import { scanWorkflowStateSchema, type ScanPageRecord, type ScanPageSummary, type ScanWorkflowRecord } from "@/lib/scan/types";
import { isPhotoGone } from "@/lib/retention/limits";
import { PING_TIMEOUT_MS } from "./timeouts";
import type { ConversationRecord, DatabaseService, NewScanTurn, ScanTurnRecord, UserPrefsRecord } from "./types";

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

// Supabase gives at most 1,000 rows a request, however many there are.
const ROWS_PER_REQUEST = 500;
// Ids to match travel in the address, which has a limit of its own.
const IDS_PER_REQUEST = 100;

/** Every row of an ordered query, however many requests that takes. */
async function allRows(
  operation: string,
  request: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { code?: string } | null; status: number }>,
): Promise<Row[]> {
  const rows: Row[] = [];
  while (true) {
    const result = await request(rows.length, rows.length + ROWS_PER_REQUEST - 1);
    check(operation, result);
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < ROWS_PER_REQUEST) return rows;
  }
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

const medicineRows = (prescriptionId: string, medicines: Prescription["medicines"]) =>
  medicines.map((medicine, position) => ({
    ...toRow(medicine),
    conflict: Boolean(medicine.conflict),
    prescription_id: prescriptionId,
    position,
  }));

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
        p_medicines: medicineRows(prescription.id, medicines),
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

  async setPerson(id, userId, person) {
    if (!UUID.test(id) || !UUID.test(userId)) return false;
    const result = await createAdminClient()
      .from("prescriptions")
      .update({ person })
      .eq("id", id)
      .eq("user_id", userId)
      .select("id");
    check("set person", result);
    return (result.data?.length ?? 0) > 0;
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
    const medicines = medicineRows(prescription.id, prescription.medicines);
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

  async listScansToDelete(before) {
    const rows = await allRows("list scans to delete", (from, to) =>
      createAdminClient()
        .from("prescriptions")
        .select("id")
        .lte("created_at", before.toISOString())
        .or("status.neq.ready,user_id.is.null")
        .order("id")
        .range(from, to),
    );
    return rows.map((row) => row.id as string);
  },

  async listUserScanIds(userId, before) {
    if (!UUID.test(userId)) return [];
    const rows = await allRows("list user scans", (from, to) =>
      createAdminClient()
        .from("prescriptions")
        .select("id")
        .eq("user_id", userId)
        .lte("created_at", before.toISOString())
        .order("id")
        .range(from, to),
    );
    return rows.map((row) => row.id as string);
  },

  async listPhotos(before) {
    const [first, pages] = await Promise.all([
      allRows("list photos", (from, to) =>
        createAdminClient()
          .from("prescriptions")
          .select("id, photo_path")
          .lte("created_at", before.toISOString())
          .not("photo_path", "is", null)
          .order("id")
          .range(from, to),
      ),
      allRows("list page photos", (from, to) =>
        createAdminClient()
          .from("scan_pages")
          .select("scan_id, image_url, prescriptions!inner(created_at)")
          .lte("prescriptions.created_at", before.toISOString())
          .not("image_url", "is", null)
          .order("id")
          .range(from, to),
      ),
    ]);
    return [
      ...first.map((row) => ({ prescriptionId: row.id as string, path: row.photo_path as string })),
      ...pages.map((row) => ({ prescriptionId: row.scan_id as string, path: row.image_url as string })),
    ];
  },

  async forgetPhotos(prescriptionId, paths) {
    const client = createAdminClient();
    const [prescription, pages] = await Promise.all([
      client.from("prescriptions").update({ photo_path: null }).eq("id", prescriptionId).in("photo_path", paths),
      client.from("scan_pages").update({ image_url: null }).eq("scan_id", prescriptionId).in("image_url", paths),
    ]);
    check("forget photo", prescription);
    check("forget page photos", pages);
  },

  async listExpiredShareLinks(now) {
    const rows = await allRows("list expired share links", (from, to) =>
      createAdminClient()
        .from("share_links")
        .select("*")
        .lte("expires_at", now.toISOString())
        .order("token")
        .range(from, to),
    );
    return rows.map((row) => parse("list expired share links", shareLinkSchema, camelKeys(row)));
  },

  async deleteShareLink(token) {
    check("delete share link", await createAdminClient().from("share_links").delete().eq("token", token));
  },

  async isAudioShared(audioPath, now) {
    const result = await createAdminClient()
      .from("share_links")
      .select("token")
      .eq("audio_path", audioPath)
      .gt("expires_at", now.toISOString())
      .limit(1);
    check("find open share link", result);
    return (result.data ?? []).length > 0;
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
    const row = toRow(attempt);
    const result = await createAdminClient().from("call_attempts").insert(row);
    if (result.error?.code === "PGRST204") {
      const legacyRow = omit(row, "family_acknowledged", "needs_whatsapp");
      check(
        "save call attempt",
        await createAdminClient().from("call_attempts").insert(legacyRow),
      );
      return;
    }
    check("save call attempt", result);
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
    const row = { ...toRow(patch), processed_at: processedAt };
    let result = await createAdminClient()
      .from("call_attempts")
      .update(row)
      .eq("attempt_id", attemptId)
      .is("processed_at", null)
      .select("attempt_id");
    if (result.error?.code === "PGRST204") {
      const legacyRow = omit(row, "family_acknowledged", "needs_whatsapp");
      result = await createAdminClient()
        .from("call_attempts")
        .update(legacyRow)
        .eq("attempt_id", attemptId)
        .is("processed_at", null)
        .select("attempt_id");
    }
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

  async listScanTurnsForScans(scanIds: string[]) {
    if (scanIds.length === 0) return [];
    const result = await createAdminClient()
      .from("scan_turns")
      .select("*")
      .in("scan_id", scanIds)
      .order("created_at", { ascending: true });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("list scan turns for scans", result);
    return (result.data ?? []).map((row) => camelKeys(row) as ScanTurnRecord);
  },

  async hasFamilyCallAttemptBetween(prescriptionId, startIso, endIso) {
    return (await this.countFamilyCallAttemptsBetween(prescriptionId, startIso, endIso)) > 0;
  },

  async countFamilyCallAttemptsBetween(prescriptionId, startIso, endIso) {
    const result = await createAdminClient()
      .from("call_attempts")
      .select("attempt_id", { count: "exact", head: true })
      .eq("prescription_id", prescriptionId)
      .eq("kind", "family")
      .gte("created_at", startIso)
      .lt("created_at", endIso);
    check("count family call attempts", result);
    return result.count ?? 0;
  },

  async hasPatientCallAttemptBetween(prescriptionId, startIso, endIso) {
    const result = await createAdminClient()
      .from("call_attempts")
      .select("attempt_id")
      .eq("prescription_id", prescriptionId)
      .eq("kind", "patient")
      .gte("created_at", startIso)
      .lt("created_at", endIso)
      .limit(1);
    check("check patient call attempt today", result);
    return (result.data?.length ?? 0) > 0;
  },

  async getRemindersForScan(scanId, userId) {
    if (!UUID.test(scanId) || !UUID.test(userId)) return [];
    const result = await createAdminClient()
      .from("reminders")
      .select("*")
      .eq("scan_id", scanId)
      .eq("user_id", userId)
      .order("time_of_day", { ascending: true });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("get reminders", result);
    return (result.data ?? []).map((row) => camelKeys(row) as ReminderRecord);
  },

  async upsertReminder(input) {
    const row = {
      user_id: input.userId,
      scan_id: input.scanId,
      time_of_day: input.timeOfDay,
      timezone: input.timezone ?? "Asia/Kolkata",
      ...(input.days == null ? {} : { days: input.days }),
      ...(input.endsAt == null ? {} : { ends_at: input.endsAt }),
      enabled: input.enabled,
    };
    const result = await createAdminClient()
      .from("reminders")
      .upsert(row, { onConflict: "user_id,scan_id,time_of_day" })
      .select("*")
      .single();
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) {
      // Fallback if 20270101010000_reminders_days.sql has not been applied yet.
      const legacy = await createAdminClient()
        .from("reminders")
        .upsert(
          {
            user_id: input.userId,
            scan_id: input.scanId,
            time_of_day: input.timeOfDay,
            timezone: input.timezone ?? "Asia/Kolkata",
            enabled: input.enabled,
          },
          { onConflict: "user_id,scan_id" },
        )
        .select("*")
        .single();
      check("upsert reminder", legacy);
      return camelKeys(legacy.data) as ReminderRecord;
    }
    check("upsert reminder", result);
    return camelKeys(result.data) as ReminderRecord;
  },

  async setRemindersEnabledForScan(scanId, userId, enabled) {
    if (!UUID.test(scanId) || !UUID.test(userId)) return [];
    const result = await createAdminClient()
      .from("reminders")
      .update({ enabled })
      .eq("scan_id", scanId)
      .eq("user_id", userId)
      .select("*")
      .order("time_of_day", { ascending: true });
    check("update reminders", result);
    return (result.data ?? []).map((row) => camelKeys(row) as ReminderRecord);
  },

  async listEnabledReminders() {
    const result = await createAdminClient()
      .from("reminders")
      .select("*")
      .eq("enabled", true);
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("list enabled reminders", result);
    return (result.data ?? []).map((row) => camelKeys(row) as ReminderRecord);
  },

  async createConversation(id, userId, sessionId) {
    const row: Record<string, unknown> = {};
    if (id && UUID.test(id)) row.id = id;
    if (userId) row.user_id = userId;
    if (sessionId) row.session_id = sessionId;
    const run = async (payload: Record<string, unknown>) => {
      const query = payload.id
        ? createAdminClient().from("conversations").upsert(payload, { onConflict: "id", ignoreDuplicates: true })
        : createAdminClient().from("conversations").insert(payload);
      return query.select("*").single();
    };
    let result = await run(row);
    if (result.error?.code === "23503" && sessionId) {
      const withoutSession = { ...row };
      delete withoutSession.session_id;
      result = await run(withoutSession);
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

  async listConversations(userId) {
    if (!UUID.test(userId)) return [];
    const result = await createAdminClient()
      .from("conversations")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("list conversations", result);
    return (result.data ?? []).map((row) => camelKeys(row) as ConversationRecord);
  },

  async deleteEmptyConversations(userId, before) {
    if (!UUID.test(userId)) return;
    const rows = await allRows("list empty conversations", (from, to) =>
      createAdminClient()
        .from("conversations")
        .select("id, prescriptions(id)")
        .eq("user_id", userId)
        .lte("created_at", before.toISOString())
        .is("prescriptions", null)
        .order("id")
        .range(from, to),
    );
    const ids = rows.map((row) => row.id as string);
    for (let start = 0; start < ids.length; start += IDS_PER_REQUEST) {
      check(
        "delete empty conversations",
        await createAdminClient()
          .from("conversations")
          .delete()
          .eq("user_id", userId)
          .in("id", ids.slice(start, start + IDS_PER_REQUEST)),
      );
    }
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

  async listUserPrescriptions(userId) {
    if (!UUID.test(userId)) return [];
    const result = await createAdminClient()
      .from("prescriptions")
      .select("*, medicines(*), messages(*)")
      .eq("user_id", userId)
      .eq("status", "ready")
      .order("created_at", { ascending: false })
      .order("position", { referencedTable: "medicines" })
      .order("id", { referencedTable: "messages" });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("list user prescriptions", result);
    return (result.data ?? []).map(toSavedPrescription);
  },

  async getPrefs(userId) {
    if (!UUID.test(userId)) return null;
    const result = await createAdminClient()
      .from("prefs")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return null;
    check("get prefs", result);
    return result.data ? (camelKeys(result.data) as UserPrefsRecord) : null;
  },

  async upsertPrefs(userId, patch) {
    const existing = await this.getPrefs(userId);
    const row = {
      user_id: userId,
      language: patch.language !== undefined ? (patch.language ?? "en-IN") : (existing?.language ?? "en-IN"),
      answer_mode: patch.answerMode ?? existing?.answerMode ?? "voice",
      updated_at: new Date().toISOString(),
    };
    const result = await createAdminClient()
      .from("prefs")
      .upsert(row, { onConflict: "user_id" })
      .select("*")
      .single();
    check("upsert prefs", result);
    return camelKeys(result.data) as UserPrefsRecord;
  },

  async createScanPages(pages) {
    if (pages.length === 0) return;
    const rows = pages.map((page) => toRow(page));
    const result = await createAdminClient()
      .from("scan_pages")
      .insert(rows);
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return;
    check("create scan pages", result);
  },

  async listScanPages(scanId) {
    if (!UUID.test(scanId)) return [];
    const result = await createAdminClient()
      .from("scan_pages")
      .select("*")
      .eq("scan_id", scanId)
      .order("page_index", { ascending: true });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return [];
    check("list scan pages", result);
    return (result.data ?? []).map((row) => camelKeys(row) as ScanPageRecord);
  },

  async listScanPageSummariesForScans(scanIds) {
    const validIds = scanIds.filter((id) => UUID.test(id));
    if (validIds.length === 0) return {};
    const result = await createAdminClient()
      .from("scan_pages")
      .select("scan_id, page_index, status, doc_type, error, image_url, created_at")
      .in("scan_id", validIds)
      .order("page_index", { ascending: true });
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return {};
    check("list scan page summaries", result);
    const out: Record<string, ScanPageSummary[]> = {};
    for (const row of (result.data ?? []) as Array<{
      scan_id: string;
      page_index: number;
      status: ScanPageSummary["status"];
      doc_type: string | null;
      error: string | null;
      image_url: string | null;
      created_at: string;
    }>) {
      const list = out[row.scan_id] ?? [];
      list.push({
        page_index: row.page_index,
        status: row.status,
        doc_type: row.doc_type,
        error: row.error,
        ...(isPhotoGone({ imageUrl: row.image_url, createdAt: row.created_at }) ? { photo_deleted: true } : {}),
      });
      out[row.scan_id] = list;
    }
    return out;
  },

  async listUserConversationCounts(userId) {
    if (!UUID.test(userId)) return {};
    const result = await createAdminClient()
      .from("prescriptions")
      .select("conversation_id")
      .eq("user_id", userId)
      .eq("status", "ready")
      .not("conversation_id", "is", null);
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return {};
    check("list user conversation counts", result);
    const counts: Record<string, number> = {};
    for (const row of (result.data ?? []) as Array<{ conversation_id: string | null }>) {
      if (!row.conversation_id) continue;
      counts[row.conversation_id] = (counts[row.conversation_id] ?? 0) + 1;
    }
    return counts;
  },

  async updateScanPage(scanId, pageIndex, patch) {
    if (!UUID.test(scanId)) return;
    const row = toRow(patch);
    const result = await createAdminClient()
      .from("scan_pages")
      .update(row)
      .eq("scan_id", scanId)
      .eq("page_index", pageIndex);
    if (result.error && isMissingSchemaError({ code: result.error.code || result.status })) return;
    check("update scan page", result);
  },

  async findUserScanByImageHash(userId, hashes) {
    if (!UUID.test(userId) || hashes.length === 0) return null;
    const pagesResult = await createAdminClient()
      .from("scan_pages")
      .select("scan_id")
      .in("image_hash", hashes);
    if (pagesResult.error && isMissingSchemaError({ code: pagesResult.error.code || pagesResult.status })) {
      return null;
    }
    check("find scan pages by hash", pagesResult);
    const scanIds = [...new Set((pagesResult.data ?? []).map((row) => String((row as { scan_id: string }).scan_id)))];
    if (scanIds.length === 0) return null;

    const rxResult = await createAdminClient()
      .from("prescriptions")
      .select("*, medicines(*), messages(*)")
      .in("id", scanIds)
      .eq("user_id", userId)
      .neq("status", "failed")
      .neq("status", "rejected")
      .order("created_at", { ascending: false })
      .order("position", { referencedTable: "medicines" })
      .order("id", { referencedTable: "messages" })
      .limit(1);
    check("find user scan by image hash", rxResult);
    const row = rxResult.data?.[0];
    return row ? toSavedPrescription(row) : null;
  },
};
