import { randomUUID } from "node:crypto";
import type { ReminderRecord } from "@/lib/calls/types";
import { PERSON_ORDER_SLACK_MS, type Medicine, type Prescription } from "@/lib/records";
import { isPhotoGone } from "@/lib/retention/limits";
import type { ScanPageSummary, ScanWorkflowRecord, ScanWorkflowState } from "@/lib/scan/types";
import type { DatabaseService, ScanTurnRecord } from "@/lib/services/types";
import { respond, state } from "./state";

const STATES = new Set(["ok", "check", "missing"]);

// The same rule the database enforces on every value read from the paper.
function assertFieldStates(medicine: Medicine) {
  for (const field of Object.values(medicine)) {
    if (typeof field !== "object" || field === null || !("state" in field)) continue;
    if (!STATES.has(field.state)) throw new Error("fake database: invalid field state");
  }
}

function requirePrescription(id: string): Prescription {
  const prescription = state.prescriptions.get(id);
  if (!prescription) throw new Error("fake database: no such prescription");
  return prescription;
}

const isKept = (id: string) => state.prescriptions.has(id) && !state.deleting.has(id);
const isAbandoned = ({ status, userId }: Prescription) => status !== "ready" || !userId;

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

  async findMedicineInfo(name) {
    await respond("database");
    return structuredClone(state.medicineInfo.get(name) ?? null);
  },

  async saveMedicineInfo(record) {
    await respond("database");
    state.medicineInfo.set(record.name, structuredClone(record));
  },

  async savePrescription(record) {
    await respond("database");
    // As in the real one, messages are saved only through addMessage.
    const prescription: Prescription & { messages?: unknown } = { ...record };
    delete prescription.messages;
    prescription.medicines.forEach(assertFieldStates);
    const { createdAt, secretHash, person } = state.prescriptions.get(prescription.id) ?? prescription;
    state.prescriptions.set(
      prescription.id,
      structuredClone({ ...prescription, createdAt, secretHash, person }),
    );
  },

  async findPrescription(id) {
    await respond("database");
    const prescription = state.prescriptions.get(id);
    if (!prescription) return null;
    return structuredClone({ ...prescription, messages: state.messages.get(id) ?? [] });
  },

  async deletePrescription(id) {
    await respond("database");
    state.prescriptions.delete(id);
    state.personChosenAt.delete(id);
    state.deleting.delete(id);
    state.messages.delete(id);
    state.scanWorkflows.delete(id);
    state.scanPages.delete(id);
    state.scanLeases.delete(id);
    for (const [token, link] of state.shareLinks) {
      if (link.prescriptionId === id) state.shareLinks.delete(token);
    }
    state.callConsents.delete(id);
    for (const [attemptId, attempt] of state.callAttempts) {
      if (attempt.prescriptionId === id) state.callAttempts.delete(attemptId);
    }
    for (const key of state.dailyFamilyAlerts) {
      if (key.startsWith(`${id}:`)) state.dailyFamilyAlerts.delete(key);
    }
    state.scanTurns.delete(id);
    for (const [key, reminder] of state.reminders) {
      if (reminder.scanId === id) state.reminders.delete(key);
    }
  },

  async setPerson(id, userId, person, chosenAt) {
    await respond("database");
    const prescription = state.prescriptions.get(id);
    if (!prescription || prescription.userId !== userId) return "missing";
    if ((state.personChosenAt.get(id) ?? 0) > chosenAt.getTime() + PERSON_ORDER_SLACK_MS) return "superseded";
    state.prescriptions.set(id, { ...prescription, person });
    state.personChosenAt.set(id, chosenAt.getTime());
    return "saved";
  },

  async createScanWorkflow(workflow: ScanWorkflowRecord) {
    await respond("database");
    if (!state.prescriptions.has(workflow.prescriptionId)) throw new Error("fake database: no such prescription");
    if (state.scanWorkflows.has(workflow.prescriptionId)) throw new Error("fake database: scan already exists");
    state.scanWorkflows.set(workflow.prescriptionId, structuredClone(workflow));
  },

  async findScanWorkflow(id) {
    await respond("database");
    return structuredClone(state.scanWorkflows.get(id) ?? null);
  },

  async claimSpeechCache({ key, path, leaseToken, leaseSeconds }) {
    await respond("database");
    const current = state.speechCache.get(key);
    if (current && current.path !== path) throw new Error("fake database: cache path mismatch");
    if (current?.ready) return "ready";
    if (current?.token && current.expiresAt > Date.now()) return "pending";
    state.speechCache.set(key, {
      path,
      token: leaseToken,
      expiresAt: Date.now() + leaseSeconds * 1_000,
      ready: false,
    });
    return "claimed";
  },

  async completeSpeechCache(key, leaseToken) {
    await respond("database");
    const current = state.speechCache.get(key);
    if (!current || current.token !== leaseToken) return false;
    state.speechCache.set(key, { ...current, token: null, expiresAt: 0, ready: true });
    return true;
  },

  async releaseSpeechCache(key, leaseToken) {
    await respond("database");
    const current = state.speechCache.get(key);
    if (current?.token === leaseToken && !current.ready) state.speechCache.delete(key);
  },

  async claimScanStep(id, leaseToken, leaseSeconds) {
    await respond("database");
    if (!state.scanWorkflows.has(id)) return false;
    const current = state.scanLeases.get(id);
    if (current && current.expiresAt > Date.now()) return false;
    state.scanLeases.set(id, { token: leaseToken, expiresAt: Date.now() + leaseSeconds * 1_000 });
    return true;
  },

  async finishScanStep(id, leaseToken, workflowState: ScanWorkflowState, prescription) {
    await respond("database");
    if (state.scanLeases.get(id)?.token !== leaseToken) return false;
    const existing = state.prescriptions.get(id);
    if (!existing) throw new Error("fake database: no such prescription");
    const record: Prescription & { messages?: unknown } = { ...prescription };
    delete record.messages;
    record.medicines.forEach(assertFieldStates);
    const { createdAt, secretHash, person } = existing;
    state.prescriptions.set(id, structuredClone({ ...record, createdAt, secretHash, person }));
    state.scanWorkflows.set(id, { prescriptionId: id, state: structuredClone(workflowState) });
    state.scanLeases.delete(id);
    return true;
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

  async deleteShareLinks(prescriptionId) {
    await respond("database");
    const links = [...state.shareLinks.values()].filter((link) => link.prescriptionId === prescriptionId);
    links.forEach((link) => state.shareLinks.delete(link.token));
    return links.map((link) => link.audioPath);
  },

  async startDeleting(id) {
    await respond("database");
    if (state.prescriptions.has(id)) state.deleting.add(id);
  },

  async startDeletingAbandoned(id) {
    await respond("database");
    const prescription = state.prescriptions.get(id);
    if (!prescription || !(isAbandoned(prescription) || state.deleting.has(id))) return false;
    state.deleting.add(id);
    return true;
  },

  async isKept(id) {
    await respond("database");
    return isKept(id);
  },

  async listScansToDelete(before) {
    await respond("database");
    return [...state.prescriptions.values()]
      .filter((rx) => state.deleting.has(rx.id) || (Date.parse(rx.createdAt) <= before.getTime() && isAbandoned(rx)))
      .map((rx) => rx.id);
  },

  async recordDeleteEverything(userId, upTo) {
    await respond("database");
    state.deletedEverything.set(userId, Math.max(state.deletedEverything.get(userId) ?? 0, upTo.getTime()));
  },

  async deletedEverythingUpTo(userId) {
    await respond("database");
    const upTo = state.deletedEverything.get(userId);
    return upTo === undefined ? null : new Date(upTo);
  },

  async listUserScanIds(userId, before) {
    await respond("database");
    return [...state.prescriptions.values()]
      .filter((rx) => rx.userId === userId && Date.parse(rx.createdAt) <= before.getTime())
      .map((rx) => rx.id);
  },

  async listPhotos(before) {
    await respond("database");
    return [...state.prescriptions.values()]
      .filter((rx) => Date.parse(rx.createdAt) <= before.getTime())
      .flatMap((rx) => [rx.photoPath, ...(state.scanPages.get(rx.id) ?? []).map((page) => page.imageUrl)]
        .filter((path) => path !== null)
        .map((path) => ({ prescriptionId: rx.id, path })));
  },

  async forgetPhotos(prescriptionId, paths) {
    await respond("database");
    const prescription = state.prescriptions.get(prescriptionId);
    if (prescription?.photoPath && paths.includes(prescription.photoPath)) {
      state.prescriptions.set(prescriptionId, { ...prescription, photoPath: null });
    }
    const pages = state.scanPages.get(prescriptionId);
    if (!pages) return;
    state.scanPages.set(
      prescriptionId,
      pages.map((page) => (page.imageUrl && paths.includes(page.imageUrl) ? { ...page, imageUrl: null } : page)),
    );
  },

  async listExpiredShareLinks(now) {
    await respond("database");
    return structuredClone([...state.shareLinks.values()].filter((link) => Date.parse(link.expiresAt) <= now.getTime()));
  },

  async deleteShareLink(token) {
    await respond("database");
    state.shareLinks.delete(token);
  },

  async isAudioShared(audioPath, now) {
    await respond("database");
    return [...state.shareLinks.values()].some(
      (link) => link.audioPath === audioPath && Date.parse(link.expiresAt) > now.getTime(),
    );
  },

  async saveCallConsent(consent) {
    await respond("database");
    requirePrescription(consent.prescriptionId);
    state.callConsents.set(consent.prescriptionId, structuredClone(consent));
  },

  async findCallConsent(prescriptionId) {
    await respond("database");
    return structuredClone(state.callConsents.get(prescriptionId) ?? null);
  },

  async listCallConsentsWithSchedules() {
    await respond("database");
    return [...state.callConsents.values()]
      .filter((consent) => consent.patientConsented && consent.dailyTimes.length > 0)
      .map((consent) => structuredClone(consent));
  },

  async saveCallAttempt(attempt) {
    await respond("database");
    requirePrescription(attempt.prescriptionId);
    state.callAttempts.set(attempt.attemptId, structuredClone(attempt));
  },

  async findCallAttempt(attemptId) {
    await respond("database");
    return structuredClone(state.callAttempts.get(attemptId) ?? null);
  },

  async claimCallAttemptProcessing(attemptId, patch) {
    await respond("database");
    const existing = state.callAttempts.get(attemptId);
    if (!existing || existing.processedAt !== null) return false;
    state.callAttempts.set(attemptId, structuredClone({
      ...existing,
      ...patch,
      processedAt: patch.processedAt ?? new Date().toISOString(),
    }));
    return true;
  },

  async hasDailyFamilyAlert(prescriptionId, medicine, dayKey) {
    await respond("database");
    return state.dailyFamilyAlerts.has(`${prescriptionId}:${medicine.toLowerCase()}:${dayKey}`);
  },

  async recordDailyFamilyAlert(prescriptionId, medicine, dayKey) {
    await respond("database");
    state.dailyFamilyAlerts.add(`${prescriptionId}:${medicine.toLowerCase()}:${dayKey}`);
  },

  async saveScanTurn(turn) {
    await respond("database");
    requirePrescription(turn.scanId);
    const record = {
      id: randomUUID(),
      scanId: turn.scanId,
      userId: turn.userId ?? null,
      createdAt: new Date().toISOString(),
      questionText: turn.questionText,
      answerText: turn.answerText,
      answerAudioUrl: turn.answerAudioUrl,
      grounded: turn.grounded,
      kind: turn.kind ?? "answer",
      parts: turn.parts ?? [],
    };
    const existing = state.scanTurns.get(turn.scanId) ?? [];
    state.scanTurns.set(turn.scanId, [...existing, structuredClone(record)]);
    return structuredClone(record);
  },

  async listScanTurns(scanId) {
    await respond("database");
    const turns = state.scanTurns.get(scanId) ?? [];
    return structuredClone([...turns].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  },

  async listScanTurnsForScans(scanIds) {
    await respond("database");
    const collected: ScanTurnRecord[] = [];
    for (const scanId of scanIds) {
      collected.push(...(state.scanTurns.get(scanId) ?? []));
    }
    return structuredClone(collected.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  },

  async listRecentTurns({ userId, scanId, conversationId, limit }) {
    await respond("database");
    const inConversation = [...state.prescriptions.values()]
      .filter((rx) => conversationId !== null && rx.conversationId === conversationId && rx.userId === userId && isKept(rx.id))
      .map(({ id }) => id);
    const turns = [...new Set([scanId, ...inConversation])]
      .flatMap((id) => state.scanTurns.get(id) ?? [])
      .filter((turn) => turn.userId === userId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-limit);
    return turns.map(({ scanId, questionText, answerText }) => ({ scanId, questionText, answerText }));
  },

  async hasFamilyCallAttemptBetween(prescriptionId, startIso, endIso) {
    return (await this.countFamilyCallAttemptsBetween(prescriptionId, startIso, endIso)) > 0;
  },

  async countFamilyCallAttemptsBetween(prescriptionId, startIso, endIso) {
    await respond("database");
    let count = 0;
    for (const attempt of state.callAttempts.values()) {
      if (
        attempt.prescriptionId === prescriptionId &&
        attempt.kind === "family" &&
        attempt.createdAt >= startIso &&
        attempt.createdAt < endIso
      ) {
        count += 1;
      }
    }
    return count;
  },

  async hasPatientCallAttemptBetween(prescriptionId, startIso, endIso) {
    await respond("database");
    for (const attempt of state.callAttempts.values()) {
      if (
        attempt.prescriptionId === prescriptionId &&
        attempt.kind === "patient" &&
        attempt.createdAt >= startIso &&
        attempt.createdAt < endIso
      ) {
        return true;
      }
    }
    return false;
  },

  async getRemindersForScan(scanId, userId) {
    await respond("database");
    return structuredClone(
      [...state.reminders.values()]
        .filter((r) => r.scanId === scanId && r.userId === userId)
        .sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay)),
    );
  },

  async upsertReminder(input) {
    await respond("database");
    const key = `${input.userId}:${input.scanId}:${input.timeOfDay}`;
    const existing = state.reminders.get(key);
    const record = {
      id: existing?.id ?? randomUUID(),
      userId: input.userId,
      scanId: input.scanId,
      timeOfDay: input.timeOfDay,
      timezone: input.timezone ?? "Asia/Kolkata",
      days: input.days ?? existing?.days ?? null,
      endsAt: input.endsAt ?? existing?.endsAt ?? null,
      enabled: input.enabled,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    state.reminders.set(key, structuredClone(record));
    return structuredClone(record);
  },

  async setRemindersEnabledForScan(scanId, userId, enabled) {
    await respond("database");
    const updated: ReminderRecord[] = [];
    for (const [key, r] of state.reminders.entries()) {
      if (r.scanId === scanId && r.userId === userId) {
        const next = { ...r, enabled };
        state.reminders.set(key, next);
        updated.push(structuredClone(next));
      }
    }
    return updated.sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay));
  },

  async listEnabledReminders() {
    await respond("database");
    return structuredClone([...state.reminders.values()].filter((r) => r.enabled));
  },

  async createConversation(id, userId, sessionId) {
    await respond("database");
    const convId = id ?? randomUUID();
    const existing = state.conversations.get(convId);
    if (existing) return structuredClone(existing);
    const record = {
      id: convId,
      userId: userId ?? null,
      sessionId: sessionId ?? null,
      createdAt: new Date().toISOString(),
    };
    state.conversations.set(convId, structuredClone(record));
    return structuredClone(record);
  },

  async findConversation(id) {
    await respond("database");
    return structuredClone(state.conversations.get(id) ?? null);
  },

  async listConversations(userId) {
    await respond("database");
    return structuredClone(
      [...state.conversations.values()]
        .filter((conv) => conv.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  },

  async deleteEmptyConversations(userId, before) {
    await respond("database");
    const inUse = new Set([...state.prescriptions.values()].map((rx) => rx.conversationId));
    for (const [id, { userId: owner, createdAt }] of state.conversations) {
      if (owner === userId && Date.parse(createdAt) <= before.getTime() && !inUse.has(id)) state.conversations.delete(id);
    }
  },

  async listConversationScans(conversationId) {
    await respond("database");
    const matches = [...state.prescriptions.values()]
      .filter((rx) => rx.conversationId === conversationId && isKept(rx.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return structuredClone(
      matches.map((rx) => ({
        ...rx,
        messages: [...(state.messages.get(rx.id) ?? [])],
      })),
    );
  },

  async listUserPrescriptions(userId) {
    await respond("database");
    const matches = [...state.prescriptions.values()]
      .filter((rx) => rx.userId === userId && rx.status === "ready" && isKept(rx.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return structuredClone(
      matches.map((rx) => ({
        ...rx,
        messages: [...(state.messages.get(rx.id) ?? [])],
      })),
    );
  },

  async getPrefs(userId) {
    await respond("database");
    return structuredClone(state.prefs.get(userId) ?? null);
  },

  async upsertPrefs(userId, patch) {
    await respond("database");
    const existing = state.prefs.get(userId);
    const record = {
      userId,
      language: patch.language !== undefined ? patch.language : (existing?.language ?? "en-IN"),
      answerMode: patch.answerMode ?? existing?.answerMode ?? "voice",
      memoryEnabled: patch.memoryEnabled ?? existing?.memoryEnabled ?? false,
      updatedAt: new Date().toISOString(),
    };
    state.prefs.set(userId, structuredClone(record));
    return structuredClone(record);
  },

  async createScanPages(pages) {
    await respond("database");
    if (pages.length === 0) return;
    const scanId = pages[0].scanId;
    const existing = state.scanPages.get(scanId) ?? [];
    state.scanPages.set(scanId, structuredClone([...existing, ...pages]));
  },

  async listScanPages(scanId) {
    await respond("database");
    const pages = state.scanPages.get(scanId) ?? [];
    return structuredClone([...pages].sort((a, b) => a.pageIndex - b.pageIndex));
  },

  async listScanPageSummariesForScans(scanIds) {
    await respond("database");
    const out: Record<string, ScanPageSummary[]> = {};
    for (const scanId of scanIds) {
      const pages = [...(state.scanPages.get(scanId) ?? [])].sort((a, b) => a.pageIndex - b.pageIndex);
      out[scanId] = pages.map((p) => ({
        page_index: p.pageIndex,
        status: p.status,
        doc_type: p.docType,
        error: p.error,
        ...(isPhotoGone(p) ? { photo_deleted: true } : {}),
      }));
    }
    return out;
  },

  async listUserConversationCounts(userId) {
    await respond("database");
    const counts: Record<string, number> = {};
    for (const rx of state.prescriptions.values()) {
      if (rx.userId === userId && rx.status === "ready" && rx.conversationId && isKept(rx.id)) {
        counts[rx.conversationId] = (counts[rx.conversationId] ?? 0) + 1;
      }
    }
    return counts;
  },

  async updateScanPage(scanId, pageIndex, patch) {
    await respond("database");
    const pages = state.scanPages.get(scanId) ?? [];
    const idx = pages.findIndex((p) => p.pageIndex === pageIndex);
    if (idx === -1) return;
    pages[idx] = structuredClone({ ...pages[idx], ...patch });
    state.scanPages.set(scanId, pages);
  },

  async findUserScanByImageHash(userId, hashes) {
    await respond("database");
    if (!userId || hashes.length === 0) return null;
    const hashSet = new Set(hashes);
    const userScans = [...state.prescriptions.values()]
      .filter((rx) => rx.userId === userId && rx.status !== "failed" && rx.status !== "rejected" && isKept(rx.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const rx of userScans) {
      const pages = state.scanPages.get(rx.id) ?? [];
      if (pages.some((page) => hashSet.has(page.imageHash))) {
        return structuredClone({ ...rx, messages: [...(state.messages.get(rx.id) ?? [])] });
      }
    }
    return null;
  },

  async listMemoryFacts(userId, person) {
    await respond("database");
    const target = person?.trim().toLowerCase();
    return structuredClone(
      [...state.memoryFacts.values()]
        .filter((f) => f.userId === userId && (!target || f.person.trim().toLowerCase() === target))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  },

  async saveMemoryFact({ userId, person, kind, fact, sourceTurnId = null, replaceId = null }) {
    await respond("database");
    const now = new Date().toISOString();
    if (replaceId) {
      const existing = state.memoryFacts.get(replaceId);
      if (existing && existing.userId === userId) {
        const updated = { ...existing, person, kind, fact, sourceTurnId, updatedAt: now };
        state.memoryFacts.set(replaceId, structuredClone(updated));
        return structuredClone(updated);
      }
    }
    const id = randomUUID();
    const record = { id, userId, person, kind, fact, sourceTurnId, createdAt: now, updatedAt: now };
    state.memoryFacts.set(id, structuredClone(record));
    return structuredClone(record);
  },

  async deleteMemoryFact(userId, id) {
    await respond("database");
    const existing = state.memoryFacts.get(id);
    if (!existing || existing.userId !== userId) return false;
    state.memoryFacts.delete(id);
    return true;
  },

  async listMemoryEpisodes(userId, person) {
    await respond("database");
    const target = person?.trim().toLowerCase();
    return structuredClone(
      [...state.memoryEpisodes.values()]
        .filter((e) => e.userId === userId && (!target || e.person.trim().toLowerCase() === target))
        .sort((a, b) => b.happenedAt.localeCompare(a.happenedAt)),
    );
  },

  async saveMemoryEpisode({ userId, conversationId, person, summary, medicines, happenedAt }) {
    await respond("database");
    const existing = [...state.memoryEpisodes.values()].find((e) => e.conversationId === conversationId);
    if (existing) return null;
    const id = randomUUID();
    const record = {
      id,
      userId,
      conversationId,
      person,
      summary,
      medicines: [...medicines],
      happenedAt,
      createdAt: new Date().toISOString(),
    };
    state.memoryEpisodes.set(id, structuredClone(record));
    return structuredClone(record);
  },

  async deleteMemoryEpisode(userId, id) {
    await respond("database");
    const existing = state.memoryEpisodes.get(id);
    if (!existing || existing.userId !== userId) return false;
    state.memoryEpisodes.delete(id);
    return true;
  },

  async deleteConversationEpisodes(userId, conversationId) {
    await respond("database");
    for (const [id, ep] of state.memoryEpisodes) {
      if (ep.userId === userId && ep.conversationId === conversationId) state.memoryEpisodes.delete(id);
    }
  },

  async deleteAllMemory(userId) {
    await respond("database");
    for (const [id, fact] of state.memoryFacts) {
      if (fact.userId === userId) state.memoryFacts.delete(id);
    }
    for (const [id, ep] of state.memoryEpisodes) {
      if (ep.userId === userId) state.memoryEpisodes.delete(id);
    }
  },
};
