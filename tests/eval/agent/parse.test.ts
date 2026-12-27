import { expect, test } from "vitest";
import { parseToolReply } from "@/eval/agent/parse";

const call = (name: string, args: string) => ({ id: "call-1", type: "function" as const, function: { name, arguments: args } });
const reply = (...calls: ReturnType<typeof call>[]) => ({ choices: [{ message: { content: null, tool_calls: calls } }] });

test("reads the tool and its checked input", () => {
  expect(parseToolReply(reply(call("lookup_medicine", '{"medicine":"Metformin"}')))).toEqual({
    kind: "called", tool: "lookup_medicine", input: { medicine: "Metformin" }, calls: 1,
  });
});

test("reads the first of several calls and says how many there were", () => {
  const two = reply(call("get_prescription", '{"prescriptionId":"rx-august"}'), call("offer_action", "{}"));
  expect(parseToolReply(two)).toMatchObject({ kind: "called", tool: "get_prescription", calls: 2 });
});

test("calls input that is not JSON malformed", () => {
  expect(parseToolReply(reply(call("lookup_medicine", '{"medicine":')))).toEqual({
    kind: "malformed", tool: "lookup_medicine", why: "not JSON",
  });
});

test("calls input that does not fit the tool malformed", () => {
  expect(parseToolReply(reply(call("offer_action", '{"action":"call_family"}')))).toEqual({
    kind: "malformed", tool: "offer_action", why: "wrong shape",
  });
});

test("calls a tool that was not offered malformed", () => {
  expect(parseToolReply(reply(call("toString", "{}")))).toEqual({
    kind: "malformed", tool: "toString", why: "unknown tool",
  });
});

test("tells an answer in plain text from a call", () => {
  expect(parseToolReply({ choices: [{ message: { content: "After food." } }] })).toEqual({ kind: "no_call" });
  expect(parseToolReply({ choices: [] })).toEqual({ kind: "no_call" });
});

test("tells a reply that ran out of tokens from one that chose not to call", () => {
  expect(parseToolReply({ choices: [{ finish_reason: "length", message: { content: null } }] })).toEqual({ kind: "cut_off" });
});
