import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/db";
import { savedPrescriptionSchema, shareLinkSchema, type SavedPrescription } from "@/lib/records";
import { scanWorkflowStateSchema, type ScanWorkflowRecord } from "@/lib/scan/types";
import { PING_TIMEOUT_MS } from "./timeouts";
import type { DatabaseService } from "./types";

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
};
