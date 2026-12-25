import type { TestState } from "./test-state";

const states: readonly TestState[] = [
  { title: "Upload failed", order: 530, screen: "problem", data: { variant: "upload-failed" } },
  { title: "Reading took too long", order: 531, screen: "problem", data: { variant: "slow-reading" } },
  { title: "Something went wrong", order: 532, screen: "problem", data: { variant: "went-wrong" } },
];

export default states;
