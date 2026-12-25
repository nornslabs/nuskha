import "server-only";
import { createAdminClient } from "@/lib/db";
import type { Medicine, Message, SavedPrescription, ShareLink } from "@/lib/records";
import type { DatabaseService } from "./types";

const PING_TIMEOUT_MS = 5_000;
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
const fromRow = <T>(row: Row) =>
  renameKeys(row, (key) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())) as T;

const omit = (row: Row, ...keys: string[]): Row =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));

const isoTime = (value: unknown) => new Date(value as string).toISOString();

/** P4: the database's message can quote the data, so only its code travels on. */
function check(operation: string, { error, status }: { error: { code?: string } | null; status: number }) {
  if (!error) return;
  throw Object.assign(new Error(`database ${operation} failed`), { code: error.code || status });
}

function toSavedPrescription(row: Row): SavedPrescription {
  return {
    ...fromRow<SavedPrescription>(omit(row, "medicines", "messages")),
    createdAt: isoTime(row.created_at),
    medicines: (row.medicines as Row[]).map((medicine) =>
      fromRow<Medicine>(omit(medicine, "prescription_id", "position")),
    ),
    messages: (row.messages as Row[]).map((message) =>
      fromRow<Message>(omit(message, "id", "prescription_id")),
    ),
  };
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
      // Milliseconds until a slot frees up; 0 means one was taken.
      const waitMs = Number(data);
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
    return { ...fromRow<ShareLink>(result.data), expiresAt: isoTime(result.data.expires_at) };
  },
};
