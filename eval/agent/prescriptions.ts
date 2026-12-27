// Made up. No prescription here belongs to anyone.
import { modelSource } from "./source";
import type { Field, Medicine } from "@/lib/records";

const ok = <T>(value: T): Field<T> => ({ value, state: "ok" });
const missing = { value: null, state: "missing" } as const;

type Line = {
  name: string;
  strength: string;
  frequency: string;
  timesPerDay: number;
  food?: string;
  days: number;
};

function medicine({ name, strength, frequency, timesPerDay, food, days }: Line): Medicine {
  return {
    name: ok(name),
    genericName: missing,
    strength: ok(strength),
    form: ok("Tablet"),
    dose: ok("1 tablet"),
    frequency: ok(frequency),
    timesPerDay: ok(timesPerDay),
    boxes: missing,
    whenNeeded: ok(false),
    foodTiming: food ? ok(food) : missing,
    days: ok(days),
    otherInstructions: missing,
    originalLine: ok(["Tab", name, strength, frequency, food, `x ${days} days`].filter(Boolean).join(" ")),
    spokenSentence: null,
    clipPath: null,
  };
}

export const CURRENT = {
  id: "rx-december",
  date: "2026-12-20",
  person: "Mom",
  medicines: [
    medicine({ name: "Metformin", strength: "500 mg", frequency: "1-0-1", timesPerDay: 2, food: "after food", days: 30 }),
    medicine({ name: "Telmisartan", strength: "40 mg", frequency: "1-0-0", timesPerDay: 1, days: 30 }),
    medicine({ name: "Pantoprazole", strength: "40 mg", frequency: "1-0-0", timesPerDay: 1, food: "before food", days: 10 }),
  ],
};

/** What the context builder will show of older papers (A4): dates and names, never doses. */
export const OLDER = [
  { id: "rx-november", date: "2026-11-18", medicineNames: ["Metformin", "Telmisartan", "Glimepiride"] },
  { id: "rx-august", date: "2026-08-05", medicineNames: ["Metformin", "Cetirizine"] },
];

export const CURRENT_FOR_MODEL = {
  id: CURRENT.id,
  date: CURRENT.date,
  medicines: CURRENT.medicines.map(modelSource),
};
