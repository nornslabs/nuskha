import { SAMPLE } from "../_sample/prescriptions";
import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Answers", order: 480, screen: "answers", data: { prescription: SAMPLE.three } },
  { title: "Answers: Hindi", order: 481, screen: "answers", data: { prescription: SAMPLE.hindiAnswers } },
  { title: "Home: question before a prescription", order: 482, screen: "home", data: { variant: "ask-first" } },
  {
    title: "Answers: S7 refusal (off-paper question)",
    order: 483,
    screen: "answers",
    data: {
      variant: "refusal",
      prescription: {
        ...SAMPLE.three,
        id: "sample-refusal",
        messages: [
          {
            sender: "patient",
            text: "Can I take this with alcohol?",
            spoken: false,
            grounded: false,
            originalLine: null,
            clipPath: null,
          },
          {
            sender: "nuskha",
            text: "Your prescription does not say this. Please ask your pharmacist.",
            spoken: true,
            grounded: false,
            originalLine: null,
            clipPath: null,
          },
        ],
      },
    },
  },
];

export default states;
