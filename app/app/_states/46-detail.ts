import { SAMPLE } from "../_sample/prescriptions";
import type { SavedPrescription } from "@/lib/records";
import type { TestState } from "./test-state";

const sheet = (order: number, title: string, prescription: SavedPrescription, medicine: number): TestState => ({
  title,
  order,
  screen: "medicines",
  sheet: "medicine",
  data: { prescription, medicine },
});

const states: readonly TestState[] = [
  sheet(460, "One medicine", SAMPLE.three, 0),
  sheet(461, "One medicine: unclear days", SAMPLE.three, 2),
  sheet(462, "One medicine: no boxes", SAMPLE.withoutBoxes, 0),
];

export default states;
