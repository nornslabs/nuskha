import { SAMPLE } from "../_sample/prescriptions";
import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Ask by voice", order: 490, screen: "voice", data: { prescription: SAMPLE.three } },
  { title: "Microphone off", order: 491, screen: "mic-off", data: { prescription: SAMPLE.three } },
];

export default states;
