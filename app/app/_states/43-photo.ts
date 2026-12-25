import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Check the photo", order: 430, screen: "check-photo" },
  { title: "Camera refused", order: 431, screen: "check-photo", data: { variant: "camera-refused" } },
];

export default states;
