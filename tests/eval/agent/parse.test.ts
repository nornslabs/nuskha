import { expect, test } from "vitest";
import { parseToolReply } from "@/eval/agent/parse";

test("reads a response with no choices as no call", () => {
  expect(parseToolReply({ choices: [] })).toEqual({ kind: "no_call" });
});
