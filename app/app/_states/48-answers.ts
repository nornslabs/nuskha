import { SAMPLE } from "../_sample/prescriptions";
import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Answers", order: 480, screen: "answers", data: { prescription: SAMPLE.three } },
  { title: "Answers: Hindi", order: 481, screen: "answers", data: { prescription: SAMPLE.hindiAnswers } },
  { title: "Home: question before a prescription", order: 482, screen: "home", data: { variant: "ask-first" } },
];

export default states;
