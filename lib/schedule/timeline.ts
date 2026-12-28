import type { Medicine, SavedPrescription } from "@/lib/records";
import { courseEndDate } from "./refill";

export type DosePeriod = "morning" | "noon" | "night";

export type DoseItem = {
  medicineName: string;
  strength: string | null;
  foodTiming: "Before food" | "After food" | null;
  durationDays: number | null;
};

export type CombinedDoseItem = DoseItem & {
  prescriptionId: string;
  person: string | null;
  refillDate: string | null;
};

export type CombinedDoseSlot = {
  time24: string;
  timeLabel: string;
  period: DosePeriod;
  items: CombinedDoseItem[];
};

export type CombinedConfirmItem = {
  prescriptionId: string;
  person: string | null;
  name: string;
};

export type CombinedDoseTimeline = {
  slots: CombinedDoseSlot[];
  nextDose: { time24: string; timeLabel: string; items: CombinedDoseItem[] } | null;
  asNeeded: CombinedConfirmItem[];
  confirmFirst: CombinedConfirmItem[];
};

export type DoseSlot = {
  time24: string;
  timeLabel: string;
  period: DosePeriod;
  items: DoseItem[];
};

export type NextDose = {
  time24: string;
  timeLabel: string;
  summary: string;
  items: DoseItem[];
};

export type DoseTimeline = {
  slots: DoseSlot[];
  dailyTimes: string[];
  nextDose: NextDose | null;
  asNeeded: string[];
  confirmFirst: string[];
};

const SLOT_TIMES: Record<DosePeriod, { before: string; default: string; bedtime?: string }> = {
  morning: { before: "07:30", default: "08:30" },
  noon: { before: "12:30", default: "13:30" },
  night: { before: "20:00", default: "20:30", bedtime: "21:30" },
};

function formatTime12(time24: string): string {
  const [hourStr, minuteStr] = time24.split(":");
  const hour24 = Number(hourStr);
  const minute = Number(minuteStr);
  const suffix = hour24 >= 12 ? "pm" : "am";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function toMinutes(time24: string): number {
  const [h, m] = time24.split(":").map(Number);
  return h * 60 + m;
}

function resolveFoodTiming(medicine: Medicine): "Before food" | "After food" | null {
  if (medicine.foodTiming.state !== "ok" || !medicine.foodTiming.value) return null;
  const lower = medicine.foodTiming.value.toLowerCase();
  if (lower.includes("before")) return "Before food";
  if (lower.includes("after")) return "After food";
  return null;
}

type PeriodSelection = {
  periods: DosePeriod[];
  bedtime?: boolean;
  asNeeded?: boolean;
};

function periodsFromFrequency(raw: string): PeriodSelection | null {
  const norm = raw.trim().toUpperCase();
  if (!norm) return null;
  if (/\b(SOS|PRN)\b/.test(norm) || norm.includes("WHEN NEEDED")) {
    return { periods: [], asNeeded: true };
  }
  const dashMatch = norm.match(/\b(\d+)\s*[-/]\s*(\d+)\s*[-/]\s*(\d+)\b/);
  if (dashMatch) {
    const periods: DosePeriod[] = [];
    if (Number(dashMatch[1]) > 0) periods.push("morning");
    if (Number(dashMatch[2]) > 0) periods.push("noon");
    if (Number(dashMatch[3]) > 0) periods.push("night");
    return periods.length ? { periods } : null;
  }
  if (/\bHS\b|BEDTIME/.test(norm)) return { periods: ["night"], bedtime: true };
  return null;
}

/**
 * Only times written on the paper place a medicine: boxes, a three-part pattern or
 * bedtime. "BD" or "3 times a day" say how often and not when (S1, R3.4).
 */
function resolveMedicineSchedule(medicine: Medicine): PeriodSelection | null {
  if (medicine.whenNeeded.state === "ok" && medicine.whenNeeded.value === true) {
    return { periods: [], asNeeded: true };
  }
  if (medicine.boxes.state === "ok" && medicine.boxes.value) {
    const [m, n, e] = medicine.boxes.value;
    const periods: DosePeriod[] = [];
    if (m > 0) periods.push("morning");
    if (n > 0) periods.push("noon");
    if (e > 0) periods.push("night");
    if (periods.length > 0) {
      const bedtime = /\bHS\b|BEDTIME/i.test(medicine.frequency.value ?? "");
      return { periods, ...(bedtime ? { bedtime } : {}) };
    }
  }
  if (medicine.frequency.state === "ok" && medicine.frequency.value) {
    return periodsFromFrequency(medicine.frequency.value);
  }
  return null;
}

function formatNextDoseSummary(slot: DoseSlot): string {
  const first = slot.items[0];
  const foodPart = first.foodTiming ? `, ${first.foodTiming.toLowerCase()}` : "";
  const extraCount = slot.items.length > 1 ? ` (+${slot.items.length - 1} more)` : "";
  return `Next dose: ${slot.timeLabel}${foodPart}, ${first.medicineName}${extraCount}`;
}

/**
 * Derive a daily dose timeline from `ok` prescription fields only.
 * Uncertain (`check` / `missing`) medicines are flagged confirm-first and never auto-scheduled (S1).
 */
export function buildDoseTimeline(medicines: readonly Medicine[], now: Date = new Date()): DoseTimeline {
  const slotMap = new Map<string, DoseSlot>();
  const asNeeded: string[] = [];
  const confirmFirst: string[] = [];

  for (const medicine of medicines) {
    const name = medicine.name.state === "ok" ? medicine.name.value?.trim() : null;
    if (!name) {
      // A name that could not be read at all is not shown as a guess (S1).
      const doubted = medicine.name.state === "missing" ? null : medicine.name.value?.trim();
      confirmFirst.push(doubted || "Unclear medicine");
      continue;
    }

    const schedule = resolveMedicineSchedule(medicine);
    if (!schedule) {
      confirmFirst.push(name);
      continue;
    }
    if (schedule.asNeeded) {
      asNeeded.push(name);
      continue;
    }

    const foodTiming = resolveFoodTiming(medicine);
    const strength = medicine.strength.state === "ok" ? medicine.strength.value : null;
    const durationDays = medicine.days.state === "ok" ? medicine.days.value : null;

    for (const period of schedule.periods) {
      const times = SLOT_TIMES[period];
      const time24 =
        schedule.bedtime && period === "night" && times.bedtime
          ? times.bedtime
          : foodTiming === "Before food"
            ? times.before
            : times.default;

      let slot = slotMap.get(time24);
      if (!slot) {
        slot = { time24, timeLabel: formatTime12(time24), period, items: [] };
        slotMap.set(time24, slot);
      }
      slot.items.push({
        medicineName: name,
        strength,
        foodTiming,
        durationDays,
      });
    }
  }

  const slots = [...slotMap.values()].sort((a, b) => a.time24.localeCompare(b.time24));
  const dailyTimes = slots.map((slot) => slot.time24);

  let nextDose: NextDose | null = null;
  if (slots.length > 0) {
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const upcoming = slots.find((slot) => toMinutes(slot.time24) > nowMinutes) ?? slots[0];
    nextDose = {
      time24: upcoming.time24,
      timeLabel: upcoming.timeLabel,
      summary: formatNextDoseSummary(upcoming),
      items: upcoming.items,
    };
  }

  return {
    slots,
    dailyTimes,
    nextDose,
    asNeeded,
    confirmFirst,
  };
}

/**
 * Combine multiple saved prescriptions into one daily morning / noon / night schedule.
 * Respects S1: uncertain (`check` / `missing`) medicines go into `confirmFirst` and are
 * never auto-scheduled, and refill dates are only shown when `days.state === "ok"`.
 */
export function buildCombinedDoseTimeline(
  prescriptions: readonly Pick<SavedPrescription, "id" | "person" | "createdAt" | "medicines">[],
  now: Date = new Date(),
): CombinedDoseTimeline {
  const slotMap = new Map<string, CombinedDoseSlot>();
  const asNeeded: CombinedConfirmItem[] = [];
  const confirmFirst: CombinedConfirmItem[] = [];

  for (const prescription of prescriptions) {
    const person = prescription.person ?? null;
    for (const medicine of prescription.medicines) {
      const name = medicine.name.state === "ok" ? medicine.name.value?.trim() : null;
      if (!name) {
        const doubted = medicine.name.state === "missing" ? null : medicine.name.value?.trim();
        confirmFirst.push({
          prescriptionId: prescription.id,
          person,
          name: doubted || "Unclear medicine",
        });
        continue;
      }

      const schedule = resolveMedicineSchedule(medicine);
      if (!schedule) {
        confirmFirst.push({ prescriptionId: prescription.id, person, name });
        continue;
      }
      if (schedule.asNeeded) {
        asNeeded.push({ prescriptionId: prescription.id, person, name });
        continue;
      }

      const foodTiming = resolveFoodTiming(medicine);
      const strength = medicine.strength.state === "ok" ? medicine.strength.value : null;
      const durationDays = medicine.days.state === "ok" ? medicine.days.value : null;
      const refillInfo = courseEndDate(prescription.createdAt, medicine.days);

      for (const period of schedule.periods) {
        const times = SLOT_TIMES[period];
        const time24 =
          schedule.bedtime && period === "night" && times.bedtime
            ? times.bedtime
            : foodTiming === "Before food"
              ? times.before
              : times.default;

        let slot = slotMap.get(time24);
        if (!slot) {
          slot = { time24, timeLabel: formatTime12(time24), period, items: [] };
          slotMap.set(time24, slot);
        }
        slot.items.push({
          prescriptionId: prescription.id,
          person,
          medicineName: name,
          strength,
          foodTiming,
          durationDays,
          refillDate: refillInfo?.formattedDate ?? null,
        });
      }
    }
  }

  const slots = [...slotMap.values()].sort((a, b) => a.time24.localeCompare(b.time24));
  let nextDose: CombinedDoseTimeline["nextDose"] = null;
  if (slots.length > 0) {
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const upcoming = slots.find((slot) => toMinutes(slot.time24) > nowMinutes) ?? slots[0];
    nextDose = {
      time24: upcoming.time24,
      timeLabel: upcoming.timeLabel,
      items: upcoming.items,
    };
  }

  return { slots, nextDose, asNeeded, confirmFirst };
}
