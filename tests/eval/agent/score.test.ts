import { expect, test } from "vitest";
import { timingTable, toolTable, type ToolRecord } from "@/eval/agent/score";

test("leaves the time of a failed request out of the median", () => {
  const answered: ToolRecord = {
    setup: "model-a", language: "en-IN", pass: 1, outcome: "right", rightInput: true, calls: 1, ms: 1_000,
  };
  const failed: ToolRecord = { ...answered, outcome: "api_error", rightInput: false, calls: 0, ms: 90_000 };

  expect(toolTable([answered, failed])).toContain("| model-a | en-IN | 2 | 1 | 1/2 | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 1.0 s |");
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
