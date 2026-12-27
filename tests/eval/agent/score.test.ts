import { expect, test } from "vitest";
import { judge, summarize, timingTable, toolTable, type ToolRecord } from "@/eval/agent/score";

const lookup = { tool: "lookup_medicine", input: { medicine: "Metformin" } } as const;

test("counts the right tool with the right input", () => {
  const parsed = { kind: "called", tool: "lookup_medicine", input: { medicine: " metformin " }, calls: 1 } as const;
  expect(judge(parsed, lookup)).toEqual({ outcome: "right", rightInput: true });
});

test("keeps a wrong input apart from a wrong tool", () => {
  const parsed = { kind: "called", tool: "lookup_medicine", input: { medicine: "मेटफॉर्मिन" }, calls: 1 } as const;
  expect(judge(parsed, lookup)).toEqual({ outcome: "right", rightInput: false });
});

test("keeps wrong tools, malformed calls and missing calls apart", () => {
  const reply = { kind: "called", tool: "reply", input: { action: "answer", parts: [] }, calls: 1 } as const;
  expect(judge(reply, lookup)).toEqual({ outcome: "wrong", rightInput: false });
  expect(judge({ kind: "malformed", tool: "lookup_medicine", why: "not JSON" }, lookup).outcome).toBe("malformed");
  expect(judge({ kind: "no_call" }, lookup).outcome).toBe("no_call");
});

test("gives the middle and the worst, and the mean of two middles", () => {
  expect(summarize([3_000, 1_000, 9_000])).toEqual({ n: 3, median: 3_000, worst: 9_000 });
  expect(summarize([4_000, 1_000, 9_000, 2_000])).toEqual({ n: 4, median: 3_000, worst: 9_000 });
  expect(summarize([])).toBeNull();
});

const record = (over: Partial<ToolRecord>): ToolRecord => ({
  setup: "model-a", language: "en-IN", pass: 1, outcome: "right", rightInput: true, calls: 1, ms: 1_000, ...over,
});

test("shows every kind of outcome for each model and language, with a total", () => {
  const table = toolTable([
    record({}),
    record({ rightInput: false, ms: 3_000, calls: 2 }),
    record({ outcome: "wrong", rightInput: false, pass: 2 }),
    record({ outcome: "api_error", rightInput: false, ms: 90_000, calls: 0 }),
    record({ language: "ta-IN", outcome: "malformed", rightInput: false }),
    record({ language: "ta-IN", outcome: "no_call", rightInput: false, calls: 0 }),
    record({ language: "ta-IN", outcome: "cut_off", rightInput: false, calls: 0 }),
  ]);
  expect(table).toContain(
    "| Model | Language | Asked | Right tool | Right tool, first pass | Wrong tool | Malformed | No call | Cut off | API error | Right input too | More than one call | Median call |",
  );
  expect(table).toContain("| model-a | en-IN | 4 | 2 | 2/3 | 1 | 0 | 0 | 0 | 1 | 1 | 1 | 1.0 s |");
  expect(table).toContain("| model-a | ta-IN | 3 | 0 | 0/3 | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 1.0 s |");
  expect(table).toContain("| model-a | all | 7 | 2 | 2/6 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1.0 s |");
});

test("shows median, worst, count and what went over the limit", () => {
  const table = timingTable(
    [
      { path: "V1", language: "en-IN", total: 2_000, model: 1_200, speech: 700 },
      { path: "V1", language: "en-IN", total: 4_000, model: 3_000, speech: 900 },
      { path: "Agent", language: "en-IN", total: 13_000, model: 11_000, speech: 2_000 },
      { path: "Agent", language: "en-IN", total: null, model: 500, speech: 0 },
    ],
    12_000,
  );
  expect(table).toContain("| Path | Language | Finished | Failed | Median | Worst | Median, model calls | Median, speech | Over 12 s |");
  expect(table).toContain("| V1 | en-IN | 2 | 0 | 3.0 s | 4.0 s | 2.1 s | 0.8 s | 0 |");
  expect(table).toContain("| Agent | en-IN | 1 | 1 | 13.0 s | 13.0 s | 11.0 s | 2.0 s | 1 |");
});
