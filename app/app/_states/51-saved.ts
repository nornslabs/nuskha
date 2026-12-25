import { SAMPLE } from "../_sample/prescriptions";
import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Saved prescriptions", order: 510, screen: "saved" },
  { title: "Saved prescriptions: none", order: 511, screen: "saved", data: { saved: [] } },
  {
    title: "Saved prescriptions: confirm delete",
    order: 512,
    screen: "saved",
    sheet: "delete",
    data: { deleting: SAMPLE.three.id },
  },
];

export default states;
