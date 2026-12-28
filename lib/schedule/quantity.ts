// Deterministic total-quantity computation for medicines (S1: never guess missing fields).
import { scheduleOf } from "@/lib/agent/paper";
import { certainMedicine } from "@/lib/readable";
import type { Medicine } from "@/lib/records";

export type QuantityUnit = "tablets" | "capsules" | "pills" | "doses";

export type MedicineQuantity = {
  /** Number of doses per day when known with confidence, else null. */
  dailyDoses: number | null;
  /** Number of days when known with confidence, else null. */
  days: number | null;
  /** Total required count (dailyDoses * days) when both are known and not as-needed, else null. */
  requiredQty: number | null;
  /** Exact unit for solid forms, or "doses" for liquids/creams/inhalers/unknown forms. */
  unit: QuantityUnit;
  /** Total volume in ml only when dose explicitly specifies an ml amount and requiredQty is known. */
  totalMl: number | null;
  /** True when the form is a liquid/syrup/drops/cream/inhaler where bottle count must not be guessed. */
  isNonSolid: boolean;
};

const SOLID_UNITS: ReadonlyArray<{ pattern: RegExp; unit: Exclude<QuantityUnit, "doses"> }> = [
  { pattern: /\b(?:cap(?:sule)?s?)\b/i, unit: "capsules" },
  { pattern: /\b(?:tab(?:let)?s?)\b/i, unit: "tablets" },
  { pattern: /\bpills?\b/i, unit: "pills" },
];

const NON_SOLID_FORM = /\b(?:syrup|suspension|liquid|solution|drop|drops|cream|ointment|gel|lotion|inhaler|spray|puff|sachet|powder|injection|ml)\b/i;
const ML_IN_DOSE = /(\d+(?:\.\d+)?)\s*ml\b/i;

export function normalizeMedicineKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/gu, " ").trim();
}

function unitFor(medicine: Medicine): { unit: QuantityUnit; isNonSolid: boolean } {
  const form = medicine.form.state === "ok" ? (medicine.form.value ?? "") : "";
  const strength = medicine.strength.state === "ok" ? (medicine.strength.value ?? "") : "";
  const combined = `${form} ${strength}`.trim();
  if (NON_SOLID_FORM.test(form) || /\bml\b/i.test(strength)) {
    return { unit: "doses", isNonSolid: true };
  }
  for (const entry of SOLID_UNITS) {
    if (entry.pattern.test(combined)) return { unit: entry.unit, isNonSolid: false };
  }
  return { unit: "doses", isNonSolid: false };
}

/**
 * Computes required total quantity strictly from confident (`state === "ok"`) fields.
 * For `1-0-1` for 5 days: `dailyDoses = 2`, `days = 5`, `requiredQty = 10`.
 * For liquids with an explicit ml dose (e.g. `5 ml`), also returns `totalMl`.
 */
export function computeMedicineQuantity(saved: Medicine): MedicineQuantity {
  const medicine = certainMedicine(saved);
  const { unit, isNonSolid } = unitFor(medicine);
  const whenNeeded = medicine.whenNeeded.state === "ok" && Boolean(medicine.whenNeeded.value);
  const { amounts, timesADay } = scheduleOf(saved);

  const dailyDoses = whenNeeded
    ? null
    : amounts
      ? amounts.reduce((sum, amount) => sum + amount, 0) || null
      : timesADay;

  const days =
    medicine.days.state === "ok" && medicine.days.value !== null && medicine.days.value > 0
      ? medicine.days.value
      : null;

  const requiredQty = dailyDoses !== null && days !== null ? Math.round(dailyDoses * days * 100) / 100 : null;

  let totalMl: number | null = null;
  if (isNonSolid && requiredQty !== null && medicine.dose.state === "ok" && medicine.dose.value) {
    const match = ML_IN_DOSE.exec(medicine.dose.value);
    if (match) {
      const perDoseMl = Number(match[1]);
      if (Number.isFinite(perDoseMl) && perDoseMl > 0) {
        totalMl = Math.round(perDoseMl * requiredQty * 100) / 100;
      }
    }
  }

  return { dailyDoses, days, requiredQty, unit, totalMl, isNonSolid };
}
