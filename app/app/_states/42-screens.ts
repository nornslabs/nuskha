import { SAMPLE } from "../_sample/prescriptions";
import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Language", order: 420, screen: "language" },
  { title: "Home", order: 421, screen: "home" },
  { title: "Home: language sheet", order: 422, screen: "home", sheet: "language" },
  { title: "Reading", order: 423, screen: "reading", data: { prescription: SAMPLE.reading } },
  { title: "Medicines", order: 424, screen: "reading", data: { prescription: SAMPLE.three } },
];

export default states;
