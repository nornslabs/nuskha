import type { Medicine, Prescription } from "@/lib/records";
import type { DatabaseService } from "@/lib/services/types";
import { respond, state } from "./state";

const STATES = new Set(["ok", "check", "missing"]);

// The same rule the database enforces on every value read from the paper.
function assertFieldStates(medicine: Medicine) {
  for (const field of Object.values(medicine)) {
    if (typeof field !== "object" || field === null) continue;
    if (!STATES.has(field.state)) throw new Error("fake database: invalid field state");
  }
}

function requirePrescription(id: string): Prescription {
  const prescription = state.prescriptions.get(id);
  if (!prescription) throw new Error("fake database: no such prescription");
  return prescription;
}

// Records are copied on the way in and out, as a real database would.
export const fakeDatabase: DatabaseService = {
  ping: () => respond("database"),

  async takeRateLimit({ key, limit, windowSeconds }) {
    await respond("database");
    const now = Date.now();
    const held = (state.rateLimits.get(key) ?? []).filter((expiresAt) => expiresAt > now);
    const allowed = held.length < limit;
    state.rateLimits.set(key, allowed ? [...held, now + windowSeconds * 1_000] : held);
    return allowed ? { allowed } : { allowed, retryAfterMs: Math.min(...held) - now };
  },

  async savePrescription(record) {
    await respond("database");
    // As in the real one, messages are saved only through addMessage.
    const prescription: Prescription & { messages?: unknown } = { ...record };
    delete prescription.messages;
    prescription.medicines.forEach(assertFieldStates);
    const { createdAt, secretHash } = state.prescriptions.get(prescription.id) ?? prescription;
    state.prescriptions.set(
      prescription.id,
      structuredClone({ ...prescription, createdAt, secretHash }),
    );
  },

  async findPrescription(id) {
    await respond("database");
    const prescription = state.prescriptions.get(id);
    if (!prescription) return null;
    return structuredClone({ ...prescription, messages: state.messages.get(id) ?? [] });
  },

  async addMessage(prescriptionId, message) {
    await respond("database");
    requirePrescription(prescriptionId);
    const earlier = state.messages.get(prescriptionId) ?? [];
    state.messages.set(prescriptionId, [...earlier, structuredClone(message)]);
  },

  async saveShareLink(link) {
    await respond("database");
    requirePrescription(link.prescriptionId);
    if (state.shareLinks.has(link.token)) throw new Error("fake database: token taken");
    state.shareLinks.set(link.token, structuredClone(link));
  },

  async findShareLink(token) {
    await respond("database");
    return structuredClone(state.shareLinks.get(token) ?? null);
  },
};
