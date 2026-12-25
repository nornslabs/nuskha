import type { Medicine } from "@/lib/records";

export type DosePeriod = "morning" | "noon" | "night";

export type DoseItem = {
  medicineName: string;
  strength: string | null;
  foodTiming: "Before food" | "After food" | null;
  durationDays: number | null;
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
  if (/\b(TDS|TID)\b/.test(norm)) return { periods: ["morning", "noon", "night"] };
  if (/\b(BD|BID)\b/.test(norm)) return { periods: ["morning", "night"] };
  if (/\bOD\b/.test(norm)) return { periods: ["morning"] };
  return null;
}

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
    if (periods.length > 0) return { periods };
  }
  if (medicine.frequency.state === "ok" && medicine.frequency.value) {
    const parsed = periodsFromFrequency(medicine.frequency.value);
    if (parsed) return parsed;
  }
  if (medicine.timesPerDay.state === "ok" && medicine.timesPerDay.value) {
    const count = medicine.timesPerDay.value;
    if (count === 1) return { periods: ["morning"] };
    if (count === 2) return { periods: ["morning", "night"] };
    if (count >= 3) return { periods: ["morning", "noon", "night"] };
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
      confirmFirst.push(medicine.name.value?.trim() || "Unclear medicine");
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
