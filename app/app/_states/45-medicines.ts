import type { SavedPrescription } from "@/lib/records";
import { SAMPLE } from "../_sample/prescriptions";
import type { TestState } from "./test-state";

// The number of days was read, but not surely (R3.3).
const unsureDays = {
  ...SAMPLE.one,
  medicines: SAMPLE.one.medicines.map((medicine) => ({ ...medicine, days: { value: 30, state: "check" as const } })),
};

const medicines = (order: number, title: string, prescription: SavedPrescription, variant?: string): TestState => ({
  title,
  order,
  screen: "medicines",
  data: { prescription, variant },
});

const states: readonly TestState[] = [
  medicines(450, "Medicines", SAMPLE.three),
  medicines(451, "Medicines: please confirm", unsureDays),
  medicines(452, "Medicines: no boxes", SAMPLE.withoutBoxes),
  medicines(453, "Medicines: none", SAMPLE.none),
  medicines(454, "Medicines: one", SAMPLE.one),
  medicines(455, "Medicines: 15", SAMPLE.fifteen),
  medicines(456, "Medicines: Hindi", SAMPLE.hindi),
  medicines(457, "Medicines: audio loading", SAMPLE.three, "audio-loading"),
  medicines(458, "Medicines: audio failed", SAMPLE.three, "audio-failed"),
  medicines(459, "Medicines: not sure", SAMPLE.notSure),
];

export default states;
