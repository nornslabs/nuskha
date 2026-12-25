import { SAMPLE } from "../_sample/prescriptions";
import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Send to family", order: 500, screen: "medicines", sheet: "share", data: { prescription: SAMPLE.three } },
];

export default states;
