import { shownBoxes } from "@/lib/design/medicine-lines";
import type { Field, Medicine } from "@/lib/records";
import { NOT_WRITTEN, type MedicineLabel } from "./labels";

export const DETAILS = ["name", "strength", "timesADay", "food", "days"] as const;
export type Detail = (typeof DETAILS)[number];
export type Outcome = "correct" | "notClear" | "wrong";

/**
 * What the app tells the patient about one detail: a value it is sure of, that
 * it is unsure ("Please confirm", "Not clear"), or nothing there at all (null).
 */
type Told = { value: string | null } | "notClear";

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
export const medicineName = (text: string) => plain(text.replace(/^\s*(tab|cap|syp|inj)\b\.?/i, ""));

function told<T>({ value, state }: Field<T>, format: (value: T) => string): Told {
  if (value === null && state === "missing") return { value: null };
  return value === null || state !== "ok" ? "notClear" : { value: format(value) };
}

/** As the medicine card does it: boxes, "only when needed", a count, or the written text to confirm. */
function toldTimesADay(medicine: Medicine): Told {
  const { frequency, whenNeeded, timesPerDay, boxes } = medicine;
  const shown = shownBoxes(medicine);
  if (shown) return told({ value: shown, state: boxes.state }, (amounts) => amounts.join("-"));
  if (frequency.state === "missing") return told(frequency, String);
  if (whenNeeded.value) return told(whenNeeded, () => "sos");
  return timesPerDay.state === "ok" && timesPerDay.value !== null ? { value: String(timesPerDay.value) } : "notClear";
}

const amount = (written: string) => {
  const [over, under = "1"] = written.split("/");
  return Number(over) / Number(under);
};

/** "1/2-0-1" the way the app's boxes hold it: "0.5-0-1". */
const timesLabel = (label: MedicineLabel["timesADay"]) =>
  typeof label === "string" && label.includes("-") ? label.split("-").map(amount).join("-") : String(label);

function outcome(expected: string, app: Told, same = (a: string, b: string) => a === b): Outcome {
  if (app === "notClear") return "notClear";
  if (app.value === null) return expected === NOT_WRITTEN ? "correct" : "notClear";
  return same(app.value, expected) ? "correct" : "wrong";
}

export type Scored = Record<Detail, { outcome: Outcome; paper: string; app: string }>;

export function score(label: MedicineLabel, medicine: Medicine): Scored {
  const detail = (expected: string, app: Told, same?: (a: string, b: string) => boolean) => ({
    outcome: outcome(expected, app, same),
    paper: expected,
    app: app === "notClear" ? "not clear" : (app.value ?? "nothing"),
  });
  const ignoringPunctuation = (a: string, b: string) => plain(a) === plain(b);
  return {
    name: detail(label.name, told(medicine.name, String), (a, b) => medicineName(a) === medicineName(b)),
    strength: detail(label.strength, told(medicine.strength, String), ignoringPunctuation),
    timesADay: detail(timesLabel(label.timesADay), toldTimesADay(medicine)),
    food: detail(label.food, told(medicine.foodTiming, String), ignoringPunctuation),
    days: detail(String(label.days), told(medicine.days, String)),
  };
}

/** A line the app did not list at all: the patient is not told to take it. */
export function missed(label: MedicineLabel): Scored {
  const detail = (paper: string | number) => ({ outcome: "wrong" as const, paper: String(paper), app: "line not listed" });
  return {
    name: detail(label.name),
    strength: detail(label.strength),
    timesADay: detail(label.timesADay),
    food: detail(label.food),
    days: detail(label.days),
  };
}
