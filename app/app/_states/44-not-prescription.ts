import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Not a prescription", order: 440, screen: "not-prescription" },
  { title: "Not a prescription: read anyway", order: 441, screen: "not-prescription", sheet: "read-anyway" },
];

export default states;
