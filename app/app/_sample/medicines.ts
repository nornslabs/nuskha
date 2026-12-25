// Made-up medicines, shaped like real results. Never from a real prescription.
import type { Field, Medicine } from "@/lib/records";

const ok = <T>(value: T): Field<T> => ({ value, state: "ok" });
const none: Field<never> = { value: null, state: "missing" };

const BLANK: Medicine = {
  name: none,
  genericName: none,
  strength: none,
  form: ok("tablet"),
  dose: ok("1"),
  frequency: none,
  timesPerDay: none,
  boxes: none,
  whenNeeded: ok(false),
  foodTiming: none,
  days: none,
  otherInstructions: none,
  originalLine: none,
  spokenSentence: null,
  clipPath: null,
};

export const pantoprazole: Medicine = {
  ...BLANK,
  name: ok("Pantoprazole"),
  strength: ok("40 mg"),
  frequency: ok("1-0-0"),
  timesPerDay: ok(1),
  boxes: ok([1, 0, 0]),
  foodTiming: ok("Before"),
  days: ok(15),
  originalLine: ok("Pantoprazole 40 mg 1-0-0 BF x 15 days"),
  spokenSentence: "Take one Pantoprazole 40 mg tablet in the morning, before food, for 15 days.",
};

export const metformin: Medicine = {
  ...BLANK,
  name: ok("Metformin"),
  strength: ok("500 mg"),
  frequency: ok("1-0-1"),
  timesPerDay: ok(2),
  boxes: ok([1, 0, 1]),
  foodTiming: ok("After"),
  days: ok(30),
  originalLine: ok("Metformin 500 mg 1-0-1 PC x 30 days"),
  spokenSentence: "Take one Metformin 500 mg tablet in the morning and at night, after food, for 30 days.",
};

/** The number of days could not be read (R3.3). */
export const telmisartan: Medicine = {
  ...BLANK,
  name: ok("Telmisartan"),
  strength: ok("40 mg"),
  frequency: ok("1-0-0"),
  timesPerDay: ok(1),
  boxes: ok([1, 0, 0]),
  days: { value: null, state: "check" },
  originalLine: { value: "Telmisartan 40 mg 1-0-0 x ~~", state: "check" },
  spokenSentence: "Take one Telmisartan 40 mg tablet in the morning. The number of days is not clear.",
};

/** Only when needed: no boxes and no daily count. */
export const paracetamol: Medicine = {
  ...BLANK,
  name: ok("Paracetamol"),
  strength: ok("650 mg"),
  frequency: ok("SOS"),
  whenNeeded: ok(true),
  originalLine: ok("Paracetamol 650 mg SOS"),
  spokenSentence: "Take one Paracetamol 650 mg tablet only when needed.",
};

/** The paper gives no times, so there are no boxes (R3.4). */
export const amoxicillin: Medicine = {
  ...BLANK,
  name: ok("Amoxicillin"),
  strength: ok("500 mg"),
  form: ok("capsule"),
  frequency: ok("BD"),
  timesPerDay: ok(2),
  days: ok(5),
  originalLine: ok("Amoxicillin 500 mg BD x 5 days"),
  spokenSentence: "Take one Amoxicillin 500 mg capsule 2 times a day for 5 days.",
};
