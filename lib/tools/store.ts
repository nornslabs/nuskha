// Persistence for agentic tools and conversation summaries.
// Uses Supabase service role in real mode (always filtering `.eq("user_id", userId)`),
// and an in-memory per-process store when `NUSKHA_FAKES=1`.
import "server-only";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServices } from "@/lib/services";
import { SEEDED_MEDICINE_PRICES, type MedicinePriceRow } from "./prices";

export type RefillRequestRecord = {
  id: string;
  userId: string;
  scanId: string | null;
  medicine: string;
  quantity: string | null;
  status: string;
  createdAt: string;
};

export type SideEffectReportRecord = {
  id: string;
  userId: string;
  scanId: string | null;
  medicine: string;
  symptom: string;
  createdAt: string;
};

export type AppointmentRecord = {
  id: string;
  userId: string;
  scanId: string | null;
  type: "doctor" | "lab";
  item: string;
  appointmentDate: string;
  slot: string | null;
  bookedBy: "patient_call" | "family_app" | "family_call";
  status: string;
  createdAt: string;
};

export type ReadingRecord = {
  id: string;
  userId: string;
  kind: "bp" | "sugar";
  value: string;
  takenAt: string;
  createdAt: string;
};

export type MedicinePurchaseRecord = {
  id: string;
  userId: string;
  prescriptionId: string;
  medicineKey: string;
  medicineName: string;
  requiredQty: number | null;
  boughtQty: number;
  unit: string;
  updatedAt: string;
};

export type ConversationSummaryRecord = {
  summary: string;
  summaryGeneratedAt: string;
};

type FakeStore = {
  refills: RefillRequestRecord[];
  sideEffects: SideEffectReportRecord[];
  appointments: AppointmentRecord[];
  readings: ReadingRecord[];
  purchases: Map<string, MedicinePurchaseRecord>;
  summaries: Map<string, ConversationSummaryRecord>;
};

const fakeStore: FakeStore = {
  refills: [],
  sideEffects: [],
  appointments: [],
  readings: [],
  purchases: new Map(),
  summaries: new Map(),
};

export type CallAttemptForSummary = {
  attemptId: string;
  prescriptionId: string;
  kind: string;
  status: string;
  duration: number | null;
  transcript: unknown;
  variables: Record<string, unknown> | null;
  summary: string | null;
  summaryGeneratedAt: string | null;
  createdAt: string;
};

type FakeCallSummary = { summary: string; summaryGeneratedAt: string };
const fakeCallSummaries = new Map<string, FakeCallSummary>();

export function resetFakeToolStore(): void {
  fakeStore.refills = [];
  fakeStore.sideEffects = [];
  fakeStore.appointments = [];
  fakeStore.readings = [];
  fakeStore.purchases.clear();
  fakeStore.summaries.clear();
  fakeCallSummaries.clear();
}

const isFakeMode = () => process.env.NUSKHA_FAKES === "1";

let cachedClient: SupabaseClient | null = null;
function supabase(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  cachedClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cachedClient;
}

export async function createRefillRequest(input: {
  userId: string;
  scanId: string | null;
  medicine: string;
  quantity?: string | null;
}): Promise<RefillRequestRecord> {
  const now = new Date().toISOString();
  if (isFakeMode()) {
    const record: RefillRequestRecord = {
      id: randomUUID(),
      userId: input.userId,
      scanId: input.scanId,
      medicine: input.medicine,
      quantity: input.quantity ?? null,
      status: "requested",
      createdAt: now,
    };
    fakeStore.refills.unshift(record);
    return record;
  }
  const { data, error } = await supabase()
    .from("refill_requests")
    .insert({
      user_id: input.userId,
      scan_id: input.scanId,
      medicine: input.medicine,
      quantity: input.quantity ?? null,
      status: "requested",
    })
    .select("*")
    .single();
  if (error) throw new Error(`refill_requests insert failed: ${error.message}`);
  return {
    id: data.id,
    userId: data.user_id,
    scanId: data.scan_id,
    medicine: data.medicine,
    quantity: data.quantity,
    status: data.status,
    createdAt: data.created_at,
  };
}

export async function listRefillRequests(userId: string, scanIds?: readonly string[]): Promise<RefillRequestRecord[]> {
  if (isFakeMode()) {
    return fakeStore.refills.filter(
      (r) => r.userId === userId && (!scanIds || !scanIds.length || (r.scanId !== null && scanIds.includes(r.scanId))),
    );
  }
  let query = supabase()
    .from("refill_requests")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (scanIds && scanIds.length > 0) query = query.in("scan_id", [...scanIds]);
  const { data, error } = await query;
  if (error) throw new Error(`refill_requests select failed: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    scanId: row.scan_id,
    medicine: row.medicine,
    quantity: row.quantity,
    status: row.status,
    createdAt: row.created_at,
  }));
}

export async function createSideEffectReport(input: {
  userId: string;
  scanId: string | null;
  medicine: string;
  symptom: string;
}): Promise<SideEffectReportRecord> {
  const now = new Date().toISOString();
  if (isFakeMode()) {
    const record: SideEffectReportRecord = {
      id: randomUUID(),
      userId: input.userId,
      scanId: input.scanId,
      medicine: input.medicine,
      symptom: input.symptom,
      createdAt: now,
    };
    fakeStore.sideEffects.unshift(record);
    return record;
  }
  const { data, error } = await supabase()
    .from("side_effect_reports")
    .insert({
      user_id: input.userId,
      scan_id: input.scanId,
      medicine: input.medicine,
      symptom: input.symptom,
    })
    .select("*")
    .single();
  if (error) throw new Error(`side_effect_reports insert failed: ${error.message}`);
  return {
    id: data.id,
    userId: data.user_id,
    scanId: data.scan_id,
    medicine: data.medicine,
    symptom: data.symptom,
    createdAt: data.created_at,
  };
}

export async function listSideEffectReports(userId: string, scanIds?: readonly string[]): Promise<SideEffectReportRecord[]> {
  if (isFakeMode()) {
    return fakeStore.sideEffects.filter(
      (r) => r.userId === userId && (!scanIds || !scanIds.length || (r.scanId !== null && scanIds.includes(r.scanId))),
    );
  }
  let query = supabase()
    .from("side_effect_reports")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (scanIds && scanIds.length > 0) query = query.in("scan_id", [...scanIds]);
  const { data, error } = await query;
  if (error) throw new Error(`side_effect_reports select failed: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    scanId: row.scan_id,
    medicine: row.medicine,
    symptom: row.symptom,
    createdAt: row.created_at,
  }));
}

export async function createAppointment(input: {
  userId: string;
  scanId: string | null;
  type: "doctor" | "lab";
  item: string;
  appointmentDate: string;
  slot?: string | null;
  bookedBy: "patient_call" | "family_app" | "family_call";
}): Promise<AppointmentRecord> {
  const now = new Date().toISOString();
  if (isFakeMode()) {
    const record: AppointmentRecord = {
      id: randomUUID(),
      userId: input.userId,
      scanId: input.scanId,
      type: input.type,
      item: input.item,
      appointmentDate: input.appointmentDate,
      slot: input.slot ?? null,
      bookedBy: input.bookedBy,
      status: "booked",
      createdAt: now,
    };
    fakeStore.appointments.unshift(record);
    return record;
  }
  const { data, error } = await supabase()
    .from("appointments")
    .insert({
      user_id: input.userId,
      scan_id: input.scanId,
      type: input.type,
      item: input.item,
      appointment_date: input.appointmentDate,
      slot: input.slot ?? null,
      booked_by: input.bookedBy,
      status: "booked",
    })
    .select("*")
    .single();
  if (error) throw new Error(`appointments insert failed: ${error.message}`);
  return {
    id: data.id,
    userId: data.user_id,
    scanId: data.scan_id,
    type: data.type,
    item: data.item,
    appointmentDate: data.appointment_date,
    slot: data.slot,
    bookedBy: data.booked_by,
    status: data.status,
    createdAt: data.created_at,
  };
}

export async function listAppointments(userId: string, scanIds?: readonly string[]): Promise<AppointmentRecord[]> {
  if (isFakeMode()) {
    return fakeStore.appointments.filter(
      (r) => r.userId === userId && (!scanIds || !scanIds.length || (r.scanId !== null && scanIds.includes(r.scanId))),
    );
  }
  let query = supabase()
    .from("appointments")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (scanIds && scanIds.length > 0) query = query.in("scan_id", [...scanIds]);
  const { data, error } = await query;
  if (error) throw new Error(`appointments select failed: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    scanId: row.scan_id,
    type: row.type,
    item: row.item,
    appointmentDate: row.appointment_date,
    slot: row.slot,
    bookedBy: row.booked_by,
    status: row.status,
    createdAt: row.created_at,
  }));
}

export async function createReading(input: {
  userId: string;
  kind: "bp" | "sugar";
  value: string;
  takenAt?: string;
}): Promise<ReadingRecord> {
  const now = new Date().toISOString();
  const takenAt = input.takenAt ?? now;
  if (isFakeMode()) {
    const record: ReadingRecord = {
      id: randomUUID(),
      userId: input.userId,
      kind: input.kind,
      value: input.value,
      takenAt,
      createdAt: now,
    };
    fakeStore.readings.unshift(record);
    return record;
  }
  const { data, error } = await supabase()
    .from("readings")
    .insert({
      user_id: input.userId,
      kind: input.kind,
      value: input.value,
      taken_at: takenAt,
    })
    .select("*")
    .single();
  if (error) throw new Error(`readings insert failed: ${error.message}`);
  return {
    id: data.id,
    userId: data.user_id,
    kind: data.kind,
    value: data.value,
    takenAt: data.taken_at,
    createdAt: data.created_at,
  };
}

export async function listRecentReadings(userId: string, limit = 5): Promise<ReadingRecord[]> {
  if (isFakeMode()) {
    return fakeStore.readings.filter((r) => r.userId === userId).slice(0, limit);
  }
  const { data, error } = await supabase()
    .from("readings")
    .select("*")
    .eq("user_id", userId)
    .order("taken_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`readings select failed: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    value: row.value,
    takenAt: row.taken_at,
    createdAt: row.created_at,
  }));
}

export async function findMedicinePrice(medicine: string): Promise<MedicinePriceRow | null> {
  const needle = medicine.trim().toLowerCase().replace(/\s+/gu, " ");
  if (!needle) return null;
  if (isFakeMode()) {
    return (
      SEEDED_MEDICINE_PRICES.find((p) => p.name === needle) ??
      SEEDED_MEDICINE_PRICES.find((p) => p.name.includes(needle) || needle.includes(p.name) || p.generic.toLowerCase().includes(needle)) ??
      null
    );
  }
  const { data, error } = await supabase()
    .from("medicine_prices")
    .select("name, generic, brand_price, generic_price, source")
    .or(`name.eq.${needle},name.ilike.%${needle}%,generic.ilike.%${needle}%`)
    .limit(1);
  if (!error && data && data.length > 0) {
    const row = data[0];
    return {
      name: row.name,
      generic: row.generic,
      brandPrice: Number(row.brand_price),
      genericPrice: Number(row.generic_price),
      source: row.source,
    };
  }
  // Fallback to bundled reference list if DB table is not seeded yet.
  return (
    SEEDED_MEDICINE_PRICES.find((p) => p.name === needle) ??
    SEEDED_MEDICINE_PRICES.find((p) => p.name.includes(needle) || needle.includes(p.name) || p.generic.toLowerCase().includes(needle)) ??
    null
  );
}

export async function updateUserReminderTime(userId: string, time: string): Promise<number> {
  type ReminderRow = { id: string; scan_id: string; time_of_day: string; enabled: boolean };
  const plan = (rows: ReminderRow[]) => {
    const byScan = new Map<string, ReminderRow[]>();
    for (const row of rows) {
      const list = byScan.get(row.scan_id) ?? [];
      list.push(row);
      byScan.set(row.scan_id, list);
    }
    const toDelete: string[] = [];
    const toEnable: string[] = [];
    const toUpdateTime: string[] = [];
    let updatedScans = 0;

    for (const scanRows of byScan.values()) {
      scanRows.sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
      const enabledRows = scanRows.filter((r) => r.enabled);
      if (enabledRows.length === 0) continue;

      const existingAtTime = scanRows.find((r) => r.time_of_day === time);
      const keep = existingAtTime ?? enabledRows[0];

      for (const row of enabledRows) {
        if (row.id !== keep.id) toDelete.push(row.id);
      }
      if (existingAtTime) {
        if (!existingAtTime.enabled) toEnable.push(existingAtTime.id);
      } else {
        toUpdateTime.push(keep.id);
      }
      updatedScans += 1;
    }

    return { toDelete, toEnable, toUpdateTime, updatedScans };
  };

  if (isFakeMode()) {
    const { state } = await import("@/lib/fakes/state");
    const entries = [...state.reminders.entries()].filter(([, r]) => r.userId === userId);
    const { toDelete, toEnable, toUpdateTime, updatedScans } = plan(
      entries.map(([, r]) => ({
        id: r.id,
        scan_id: r.scanId,
        time_of_day: r.timeOfDay,
        enabled: r.enabled,
      })),
    );
    const deleteSet = new Set(toDelete);
    const enableSet = new Set(toEnable);
    const updateSet = new Set(toUpdateTime);

    for (const [key, r] of entries) {
      if (deleteSet.has(r.id)) {
        state.reminders.delete(key);
      } else if (enableSet.has(r.id)) {
        state.reminders.set(key, { ...r, enabled: true });
      } else if (updateSet.has(r.id)) {
        state.reminders.delete(key);
        const next = { ...r, timeOfDay: time };
        state.reminders.set(`${next.userId}:${next.scanId}:${next.timeOfDay}`, next);
      }
    }
    return updatedScans;
  }

  const client = supabase();
  const { data: rows, error: selectError } = await client
    .from("reminders")
    .select("id, scan_id, time_of_day, enabled")
    .eq("user_id", userId);
  if (selectError) throw new Error(`reminders select failed: ${selectError.message}`);

  const { toDelete, toEnable, toUpdateTime, updatedScans } = plan((rows ?? []) as ReminderRow[]);

  if (toDelete.length > 0) {
    const { error } = await client.from("reminders").delete().eq("user_id", userId).in("id", toDelete);
    if (error) throw new Error(`reminders delete failed: ${error.message}`);
  }
  if (toEnable.length > 0) {
    const { error } = await client
      .from("reminders")
      .update({ enabled: true })
      .eq("user_id", userId)
      .in("id", toEnable);
    if (error) throw new Error(`reminders enable failed: ${error.message}`);
  }
  if (toUpdateTime.length > 0) {
    const { error } = await client
      .from("reminders")
      .update({ time_of_day: time })
      .eq("user_id", userId)
      .in("id", toUpdateTime);
    if (error) throw new Error(`reminders update failed: ${error.message}`);
  }
  return updatedScans;
}

export async function findCallAttemptOwner(
  attemptId: string,
): Promise<{ userId: string; scanId: string; kind: string } | null> {
  if (isFakeMode()) return null;
  const { data: attempt } = await supabase()
    .from("call_attempts")
    .select("prescription_id, kind")
    .eq("attempt_id", attemptId)
    .maybeSingle();
  if (!attempt?.prescription_id) return null;
  const { data: rx } = await supabase()
    .from("prescriptions")
    .select("id, user_id")
    .eq("id", attempt.prescription_id)
    .maybeSingle();
  if (!rx?.user_id) return null;
  return { userId: rx.user_id, scanId: rx.id, kind: attempt.kind ?? "patient" };
}

export async function findOwnerByScanId(
  scanId: string,
): Promise<{ userId: string; scanId: string; kind: string } | null> {
  if (isFakeMode()) return null;
  const { data: rx } = await supabase()
    .from("prescriptions")
    .select("id, user_id")
    .eq("id", scanId)
    .maybeSingle();
  if (!rx?.user_id) return null;
  return { userId: rx.user_id, scanId: rx.id, kind: "patient" };
}

export async function findMostRecentActiveCallOwner(): Promise<{ userId: string; scanId: string; kind: string } | null> {
  if (isFakeMode()) return null;
  const { data: attempt, error: attErr } = await supabase()
    .from("call_attempts")
    .select("prescription_id, kind, created_at")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (attErr || !attempt?.prescription_id) {
    console.warn(`tools: latest call_attempt missing (err=${attErr?.message ?? "none"})`);
    return null;
  }
  const { data: rx, error: rxErr } = await supabase()
    .from("prescriptions")
    .select("id, user_id")
    .eq("id", attempt.prescription_id)
    .maybeSingle();
  if (rxErr || !rx?.user_id) {
    console.warn(`tools: prescription owner missing for latest call (err=${rxErr?.message ?? "none"})`);
    return null;
  }
  return { userId: rx.user_id, scanId: rx.id, kind: attempt.kind ?? "patient" };
}

export type SummaryCallAttempt = {
  kind: string;
  status: string;
  taken: string | null;
  medicine: string | null;
  sideEffect: boolean;
  wantsCallback: boolean;
  createdAt: string;
};

export async function listCallAttemptsForScans(scanIds: readonly string[]): Promise<SummaryCallAttempt[]> {
  if (!scanIds.length || isFakeMode()) return [];
  const { data, error } = await supabase()
    .from("call_attempts")
    .select("kind, status, taken, medicine, side_effect, wants_callback, created_at")
    .in("prescription_id", [...scanIds])
    .order("created_at", { ascending: true });
  if (error) return [];
  return (data ?? []).map((row) => ({
    kind: row.kind,
    status: row.status,
    taken: row.taken,
    medicine: row.medicine,
    sideEffect: Boolean(row.side_effect),
    wantsCallback: Boolean(row.wants_callback),
    createdAt: row.created_at,
  }));
}

export async function saveConversationSummary(
  conversationId: string,
  userId: string,
  summary: string,
): Promise<ConversationSummaryRecord> {
  const summaryGeneratedAt = new Date().toISOString();
  if (isFakeMode()) {
    const record = { summary, summaryGeneratedAt };
    fakeStore.summaries.set(`${userId}:${conversationId}`, record);
    return record;
  }
  const { error } = await supabase()
    .from("conversations")
    .update({ summary, summary_generated_at: summaryGeneratedAt })
    .eq("id", conversationId)
    .eq("user_id", userId);
  if (error) throw new Error(`conversations summary update failed: ${error.message}`);
  return { summary, summaryGeneratedAt };
}

export async function getConversationSummary(
  conversationId: string,
  userId: string,
): Promise<ConversationSummaryRecord | null> {
  if (isFakeMode()) {
    return fakeStore.summaries.get(`${userId}:${conversationId}`) ?? null;
  }
  const { data, error } = await supabase()
    .from("conversations")
    .select("summary, summary_generated_at")
    .eq("id", conversationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data?.summary || !data.summary_generated_at) return null;
  return { summary: data.summary, summaryGeneratedAt: data.summary_generated_at };
}

export async function findCallAttemptForSummary(
  attemptId: string,
  userId: string,
): Promise<CallAttemptForSummary | null> {
  if (isFakeMode()) {
    const { state } = await import("@/lib/fakes/state");
    const attempt = state.callAttempts.get(attemptId);
    if (!attempt) return null;
    const rx = state.prescriptions.get(attempt.prescriptionId);
    if (rx?.userId && rx.userId !== userId) return null;
    const saved = fakeCallSummaries.get(attemptId);
    return {
      attemptId: attempt.attemptId,
      prescriptionId: attempt.prescriptionId,
      kind: attempt.kind,
      status: attempt.status,
      duration: attempt.duration ?? null,
      transcript: attempt.transcript,
      variables: (attempt.variables as Record<string, unknown> | null) ?? null,
      summary: saved?.summary ?? null,
      summaryGeneratedAt: saved?.summaryGeneratedAt ?? null,
      createdAt: attempt.createdAt,
    };
  }
  const { data: attempt, error } = await supabase()
    .from("call_attempts")
    .select("attempt_id, prescription_id, kind, status, duration, transcript, variables, summary, summary_generated_at, created_at")
    .eq("attempt_id", attemptId)
    .maybeSingle();
  if (error || !attempt?.prescription_id) return null;
  const { data: rx } = await supabase()
    .from("prescriptions")
    .select("user_id")
    .eq("id", attempt.prescription_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!rx?.user_id) return null;
  return {
    attemptId: attempt.attempt_id,
    prescriptionId: attempt.prescription_id,
    kind: attempt.kind,
    status: attempt.status,
    duration: attempt.duration,
    transcript: attempt.transcript,
    variables: (attempt.variables as Record<string, unknown> | null) ?? null,
    summary: attempt.summary ?? null,
    summaryGeneratedAt: attempt.summary_generated_at ?? null,
    createdAt: attempt.created_at,
  };
}

export async function saveCallAttemptSummary(
  attemptId: string,
  userId: string,
  summary: string,
): Promise<{ summary: string; summaryGeneratedAt: string }> {
  const summaryGeneratedAt = new Date().toISOString();
  if (isFakeMode()) {
    fakeCallSummaries.set(attemptId, { summary, summaryGeneratedAt });
    return { summary, summaryGeneratedAt };
  }
  const existing = await findCallAttemptForSummary(attemptId, userId);
  if (!existing) throw new Error("call attempt not found for user");
  const { error } = await supabase()
    .from("call_attempts")
    .update({ summary, summary_generated_at: summaryGeneratedAt })
    .eq("attempt_id", attemptId);
  if (error) throw new Error(`call_attempts summary update failed: ${error.message}`);
  return { summary, summaryGeneratedAt };
}

export async function listCallCardsForScan(
  scanId: string,
  userId: string,
): Promise<Array<{
  attemptId: string;
  kind: string;
  status: string;
  duration: number | null;
  hasTranscript: boolean;
  summary: string | null;
  summaryGeneratedAt: string | null;
  createdAt: string;
}>> {
  if (isFakeMode()) {
    const { state } = await import("@/lib/fakes/state");
    const rx = state.prescriptions.get(scanId);
    if (!rx || (rx.userId && rx.userId !== userId)) return [];
    return [...state.callAttempts.values()]
      .filter((a) => a.prescriptionId === scanId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((a) => {
        const saved = fakeCallSummaries.get(a.attemptId);
        const hasTranscript = Array.isArray(a.transcript)
          ? a.transcript.length > 0
          : Boolean(a.transcript);
        return {
          attemptId: a.attemptId,
          kind: a.kind,
          status: a.status,
          duration: a.duration ?? null,
          hasTranscript,
          summary: saved?.summary ?? null,
          summaryGeneratedAt: saved?.summaryGeneratedAt ?? null,
          createdAt: a.createdAt,
        };
      });
  }
  const { data: rx } = await supabase()
    .from("prescriptions")
    .select("id")
    .eq("id", scanId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!rx) return [];
  const { data, error } = await supabase()
    .from("call_attempts")
    .select("attempt_id, kind, status, duration, transcript, summary, summary_generated_at, created_at")
    .eq("prescription_id", scanId)
    .order("created_at", { ascending: false });
  if (error) return [];
  return (data ?? []).map((row) => ({
    attemptId: row.attempt_id,
    kind: row.kind,
    status: row.status,
    duration: row.duration,
    hasTranscript: Array.isArray(row.transcript) ? row.transcript.length > 0 : Boolean(row.transcript),
    summary: row.summary ?? null,
    summaryGeneratedAt: row.summary_generated_at ?? null,
    createdAt: row.created_at,
  }));
}

export type CareActivity = {
  reminderTimes: string[];
  refills: RefillRequestRecord[];
  appointments: AppointmentRecord[];
  sideEffects: SideEffectReportRecord[];
  readings: ReadingRecord[];
};

export async function listCareActivityForScan(scanId: string, userId: string): Promise<CareActivity> {
  const empty: CareActivity = {
    reminderTimes: [],
    refills: [],
    appointments: [],
    sideEffects: [],
    readings: [],
  };
  const database = getServices().database;
  const rx = await database.findPrescription(scanId);
  if (!rx || (rx.userId && rx.userId !== userId)) return empty;

  const [reminders, refills, appointments, sideEffects, readings] = await Promise.all([
    database.getRemindersForScan(scanId, userId).catch(() => []),
    listRefillRequests(userId, [scanId]).catch(() => []),
    listAppointments(userId, [scanId]).catch(() => []),
    listSideEffectReports(userId, [scanId]).catch(() => []),
    listRecentReadings(userId, 5).catch(() => []),
  ]);

  return {
    reminderTimes: reminders.filter((r) => r.enabled).map((r) => r.timeOfDay),
    refills: refills.slice(0, 5),
    appointments: appointments.slice(0, 5),
    sideEffects: sideEffects.slice(0, 5),
    readings: readings.slice(0, 5),
  };
}

export type CareOverviewCall = {
  attemptId: string;
  prescriptionId: string;
  person: string | null;
  kind: string;
  status: string;
  duration: number | null;
  familyAcknowledged: boolean;
  summary: string | null;
  createdAt: string;
};

export type CareOverview = {
  reminderTimes: string[];
  calls: CareOverviewCall[];
  refills: RefillRequestRecord[];
  appointments: AppointmentRecord[];
  sideEffects: SideEffectReportRecord[];
  readings: ReadingRecord[];
  purchases: MedicinePurchaseRecord[];
};

const purchaseMapKey = (userId: string, prescriptionId: string, medicineKey: string) =>
  `${userId}:${prescriptionId}:${medicineKey}`;

export async function listMedicinePurchases(
  userId: string,
  prescriptionId?: string,
): Promise<MedicinePurchaseRecord[]> {
  if (!userId) return [];
  if (isFakeMode()) {
    return [...fakeStore.purchases.values()]
      .filter((p) => p.userId === userId && (!prescriptionId || p.prescriptionId === prescriptionId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  let query = supabase()
    .from("medicine_purchases")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (prescriptionId) query = query.eq("prescription_id", prescriptionId);
  const { data, error } = await query;
  if (error) throw new Error(`medicine_purchases select failed: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    prescriptionId: row.prescription_id,
    medicineKey: row.medicine_key,
    medicineName: row.medicine_name,
    requiredQty: row.required_qty === null || row.required_qty === undefined ? null : Number(row.required_qty),
    boughtQty: Number(row.bought_qty),
    unit: row.unit,
    updatedAt: row.updated_at,
  }));
}

export async function upsertMedicinePurchase(input: {
  userId: string;
  prescriptionId: string;
  medicineKey: string;
  medicineName: string;
  requiredQty: number | null;
  quantity: number;
  mode: "set" | "add";
  unit: string;
}): Promise<MedicinePurchaseRecord> {
  const now = new Date().toISOString();
  if (isFakeMode()) {
    const key = purchaseMapKey(input.userId, input.prescriptionId, input.medicineKey);
    const existing = fakeStore.purchases.get(key);
    const nextBought =
      input.mode === "add" ? (existing?.boughtQty ?? 0) + input.quantity : input.quantity;
    const record: MedicinePurchaseRecord = {
      id: existing?.id ?? randomUUID(),
      userId: input.userId,
      prescriptionId: input.prescriptionId,
      medicineKey: input.medicineKey,
      medicineName: input.medicineName,
      requiredQty: input.requiredQty,
      boughtQty: Math.max(0, Math.round(nextBought * 100) / 100),
      unit: input.unit,
      updatedAt: now,
    };
    fakeStore.purchases.set(key, record);
    return record;
  }

  let nextBought = input.quantity;
  if (input.mode === "add") {
    const { data: existing } = await supabase()
      .from("medicine_purchases")
      .select("bought_qty")
      .eq("user_id", input.userId)
      .eq("prescription_id", input.prescriptionId)
      .eq("medicine_key", input.medicineKey)
      .maybeSingle();
    if (existing) nextBought = Number(existing.bought_qty) + input.quantity;
  }
  const boughtQty = Math.max(0, Math.round(nextBought * 100) / 100);

  const { data, error } = await supabase()
    .from("medicine_purchases")
    .upsert(
      {
        user_id: input.userId,
        prescription_id: input.prescriptionId,
        medicine_key: input.medicineKey,
        medicine_name: input.medicineName,
        required_qty: input.requiredQty,
        bought_qty: boughtQty,
        unit: input.unit,
        updated_at: now,
      },
      { onConflict: "user_id,prescription_id,medicine_key" },
    )
    .select("*")
    .single();
  if (error) throw new Error(`medicine_purchases upsert failed: ${error.message}`);
  return {
    id: data.id,
    userId: data.user_id,
    prescriptionId: data.prescription_id,
    medicineKey: data.medicine_key,
    medicineName: data.medicine_name,
    requiredQty: data.required_qty === null || data.required_qty === undefined ? null : Number(data.required_qty),
    boughtQty: Number(data.bought_qty),
    unit: data.unit,
    updatedAt: data.updated_at,
  };
}

/**
 * Aggregated caregiver/family snapshot for one signed-in user across all their prescriptions.
 * Strictly scoped by `userId` (RLS + explicit `.eq("user_id", userId)` filters).
 * Never returns prescription photos or raw file URLs.
 */
export async function listCareOverview(userId: string): Promise<CareOverview> {
  if (!userId) {
    return {
      reminderTimes: [],
      calls: [],
      refills: [],
      appointments: [],
      sideEffects: [],
      readings: [],
      purchases: [],
    };
  }
  const database = getServices().database;
  const prescriptions = await database.listUserPrescriptions(userId).catch(() => []);
  const personByScan = new Map(prescriptions.map((rx) => [rx.id, rx.person ?? null]));
  const scanIds = prescriptions.map((rx) => rx.id);

  const [remindersPerScan, calls, refills, appointments, sideEffects, readings, purchases] = await Promise.all([
    Promise.all(scanIds.map((scanId) => database.getRemindersForScan(scanId, userId).catch(() => []))),
    (async (): Promise<CareOverviewCall[]> => {
      if (scanIds.length === 0) return [];
      if (isFakeMode()) {
        const { state } = await import("@/lib/fakes/state");
        const scanSet = new Set(scanIds);
        return [...state.callAttempts.values()]
          .filter((a) => scanSet.has(a.prescriptionId))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 20)
          .map((a) => ({
            attemptId: a.attemptId,
            prescriptionId: a.prescriptionId,
            person: personByScan.get(a.prescriptionId) ?? null,
            kind: a.kind,
            status: a.status,
            duration: a.duration ?? null,
            familyAcknowledged: Boolean(a.familyAcknowledged),
            summary: fakeCallSummaries.get(a.attemptId)?.summary ?? null,
            createdAt: a.createdAt,
          }));
      }
      const { data, error } = await supabase()
        .from("call_attempts")
        .select("attempt_id, prescription_id, kind, status, duration, family_acknowledged, summary, created_at")
        .in("prescription_id", scanIds)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) return [];
      return (data ?? []).map((row) => ({
        attemptId: row.attempt_id,
        prescriptionId: row.prescription_id,
        person: personByScan.get(row.prescription_id) ?? null,
        kind: row.kind,
        status: row.status,
        duration: row.duration,
        familyAcknowledged: Boolean(row.family_acknowledged),
        summary: row.summary ?? null,
        createdAt: row.created_at,
      }));
    })(),
    listRefillRequests(userId).catch(() => []),
    listAppointments(userId).catch(() => []),
    listSideEffectReports(userId).catch(() => []),
    listRecentReadings(userId, 30).catch(() => []),
    listMedicinePurchases(userId).catch(() => []),
  ]);

  const reminderTimes = [...new Set(
    remindersPerScan.flat().filter((r) => r.enabled).map((r) => r.timeOfDay),
  )].sort();

  return {
    reminderTimes,
    calls,
    refills,
    appointments,
    sideEffects,
    readings,
    purchases,
  };
}
