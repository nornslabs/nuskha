// The seven agentic tool handlers. All return small, truthful JSON objects;
// none give medical advice, change doses, or diagnose.
import "server-only";
import { placeFamilyCall } from "@/lib/calls/workflow";
import { computeMedicineQuantity, normalizeMedicineKey } from "@/lib/schedule/quantity";
import { getServices } from "@/lib/services";
import type { ToolContext } from "./auth";
import {
  createAppointment,
  createReading,
  createRefillRequest,
  createSideEffectReport,
  findMedicinePrice,
  updateUserReminderTime,
  upsertMedicinePurchase,
} from "./store";

const DATE_YYYY_MM_DD = /^\d{4}-\d{2}-\d{2}$/;
const NEXT_SLOTS = ["08:00", "09:30", "11:00"];
const PERIOD_HALF: Record<string, "am" | "pm"> = {
  am: "am",
  subah: "am",
  morning: "am",
  pm: "pm",
  dopahar: "pm",
  afternoon: "pm",
  sham: "pm",
  shaam: "pm",
  evening: "pm",
  raat: "pm",
  night: "pm",
};

/** Converts common 24-hour, 12-hour, and colloquial period inputs into `HH:MM`. */
export function normalizeReminderTime(raw: string): string | null {
  const text = raw.trim().toLowerCase().replace(/\./g, ":").replace(/\s+/g, " ");
  if (!text) return null;

  const hhmm = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text);
  if (hhmm) return `${hhmm[1].padStart(2, "0")}:${hhmm[2]}`;

  const match =
    /^(?:(am|pm|subah|morning|dopahar|afternoon|shaa?m|evening|raat|night)\s+)?(\d{1,2})(?::([0-5]\d))?(?:\s*(am|pm|subah|morning|dopahar|afternoon|shaa?m|evening|raat|night))?(?:\s*baje)?$/.exec(
      text,
    );
  if (!match) return null;

  const period = match[1] ?? match[4];
  if (!period) return null;

  let hour = Number(match[2]);
  const minute = match[3] ?? "00";
  if (!Number.isInteger(hour) || hour < 1 || hour > 12) return null;

  const half = PERIOD_HALF[period];
  hour = half === "am" ? (hour === 12 ? 0 : hour) : hour === 12 ? 12 : hour + 12;
  return `${String(hour).padStart(2, "0")}:${minute}`;
}

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/gu, " ").trim();

function matchesMedicine(candidate: string, medName: string | null, genericName: string | null): boolean {
  const c = norm(candidate);
  if (!c) return false;
  return [medName, genericName].some((field) => {
    if (!field) return false;
    const f = norm(field);
    return f === c || f.includes(c) || c.includes(f);
  });
}

async function latestPrescriptionFor(ctx: ToolContext) {
  const db = getServices().database;
  if (ctx.scanId) {
    const rx = await db.findPrescription(ctx.scanId);
    if (rx && (!rx.userId || rx.userId === ctx.userId)) return rx;
  }
  const all = await db.listUserPrescriptions(ctx.userId);
  return all[0] ?? null;
}

async function notifyFamilyBestEffort(
  ctx: ToolContext,
  reason: "side_effect" | "emergency",
): Promise<boolean> {
  if (ctx.channel === "family_call") return false;
  const rx = await latestPrescriptionFor(ctx);
  if (!rx) return false;
  try {
    const result = await placeFamilyCall(rx.id, null, {
      userId: ctx.userId,
      escalationReason: reason,
    });
    return Boolean(result && "attemptId" in result);
  } catch (error) {
    console.warn(`tools: family escalation (${reason}) skipped`, error instanceof Error ? error.name : "unknown");
    return false;
  }
}

export async function runRequestRefill(
  args: { medicine: string; quantity?: string },
  ctx: ToolContext,
) {
  const rx = await latestPrescriptionFor(ctx);
  const found = rx?.medicines.find((m) =>
    matchesMedicine(args.medicine, m.name.value, m.genericName.value),
  );
  if (!rx || !found) {
    return { ok: false, reason: "not_on_prescription" as const };
  }
  const canonicalName = found.name.value?.trim() || args.medicine.trim();
  await createRefillRequest({
    userId: ctx.userId,
    scanId: rx.id,
    medicine: canonicalName,
    quantity: args.quantity?.trim() || null,
  });
  return { ok: true, medicine: canonicalName, status: "requested" as const };
}

export async function runSetReminderTime(args: { time: string }, ctx: ToolContext) {
  const time = normalizeReminderTime(args.time);
  if (!time) {
    return { ok: false, reason: "invalid_time" as const, expected: "HH:MM (24-hour)" };
  }
  const updated = await updateUserReminderTime(ctx.userId, time);
  return { ok: true, time, updated_reminders: updated };
}

export async function runReportSideEffect(
  args: { medicine: string; symptom: string },
  ctx: ToolContext,
) {
  const rx = await latestPrescriptionFor(ctx);
  await createSideEffectReport({
    userId: ctx.userId,
    scanId: rx?.id ?? ctx.scanId,
    medicine: args.medicine.trim(),
    symptom: args.symptom.trim(),
  });
  const familyNotified = await notifyFamilyBestEffort(ctx, "side_effect");
  return {
    ok: true,
    logged: true,
    family_notified: familyNotified,
    message: "I have noted this. Please contact your doctor.",
  };
}

export async function runBookLabTest(
  args: { test: string; date: string; confirmed?: boolean },
  ctx: ToolContext,
) {
  const date = args.date.trim();
  if (!DATE_YYYY_MM_DD.test(date)) {
    return { ok: true, booked: false, reason: "invalid_date", next_slots: NEXT_SLOTS };
  }
  if (!args.confirmed) {
    return {
      ok: true,
      booked: false,
      needs_confirmation: true,
      test: args.test.trim(),
      date,
      next_slots: NEXT_SLOTS,
    };
  }
  const bookedBy: "patient_call" | "family_app" | "family_call" =
    ctx.channel === "family_call"
      ? "family_call"
      : ctx.channel === "chat"
        ? "family_app"
        : "patient_call";
  const record = await createAppointment({
    userId: ctx.userId,
    scanId: ctx.scanId,
    type: "lab",
    item: args.test.trim(),
    appointmentDate: date,
    slot: NEXT_SLOTS[0],
    bookedBy,
  });
  return {
    ok: true,
    booked: true,
    appointment_id: record.id,
    test: record.item,
    date: record.appointmentDate,
    slot: record.slot,
    next_slots: NEXT_SLOTS,
  };
}

export async function runCheckPrice(args: { medicine: string }) {
  const row = await findMedicinePrice(args.medicine);
  if (!row) {
    return { ok: false, reason: "price_not_found" as const, medicine: args.medicine.trim() };
  }
  return {
    ok: true,
    medicine: row.name,
    brand_price: row.brandPrice,
    generic_price: row.genericPrice,
    generic_name: row.generic,
    source: row.source,
  };
}

export async function runLogReading(
  args: { kind: "bp" | "sugar"; value: string; taken_at?: string },
  ctx: ToolContext,
) {
  const record = await createReading({
    userId: ctx.userId,
    kind: args.kind,
    value: args.value.trim(),
    takenAt: args.taken_at?.trim() || undefined,
  });
  return { ok: true, kind: record.kind, value: record.value, taken_at: record.takenAt };
}

export async function runRecordPurchase(
  args: { medicine: string; quantity: number; mode?: "set" | "add" },
  ctx: ToolContext,
) {
  const rx = await latestPrescriptionFor(ctx);
  const found = rx?.medicines.find((m) =>
    matchesMedicine(args.medicine, m.name.value, m.genericName.value),
  );
  if (!rx || !found) {
    return { ok: false, reason: "not_on_prescription" as const };
  }
  const canonicalName = found.name.value?.trim() || args.medicine.trim();
  const medicineKey = normalizeMedicineKey(canonicalName);
  const computed = computeMedicineQuantity(found);
  const record = await upsertMedicinePurchase({
    userId: ctx.userId,
    prescriptionId: rx.id,
    medicineKey,
    medicineName: canonicalName,
    requiredQty: computed.requiredQty,
    quantity: args.quantity,
    mode: args.mode ?? "set",
    unit: computed.unit,
  });
  const remainingQty =
    record.requiredQty !== null
      ? Math.max(0, Math.round((record.requiredQty - record.boughtQty) * 100) / 100)
      : null;
  return {
    ok: true,
    medicine: record.medicineName,
    requiredQty: record.requiredQty,
    boughtQty: record.boughtQty,
    remainingQty,
    unit: record.unit,
  };
}

export async function runEscalateEmergency(args: { reason: string }, ctx: ToolContext) {
  const familyNotified = await notifyFamilyBestEffort(ctx, "emergency");
  return {
    ok: true,
    escalated: true,
    reason: args.reason.trim(),
    family_notified: familyNotified,
    end_call: true,
    message: "Please go to the nearest hospital or call an ambulance.",
  };
}
