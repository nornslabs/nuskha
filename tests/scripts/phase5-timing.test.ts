import { expect, test } from "vitest";
import { parseTimingCsv, summarizeTimingRuns } from "@/scripts/quality/timing-report";

function csvWithRuns(photoRunsUnderTarget: number, readyToTextMs = 999, textToFirstClipMs = 3_999): string {
  const rows = ["run,device,network,ready_to_text_ms,text_to_first_clip_ms,photo_to_finished_ms"];
  for (let run = 1; run <= 100; run += 1) {
    const photoToFinishedMs = run <= photoRunsUnderTarget ? 21_999 : 22_000;
    const device = run % 2 === 0 ? "Pixel 7, Android" : "iPhone 15 Pro";
    rows.push(`${run},"${device}",Wi-Fi,${readyToTextMs},${textToFirstClipMs},${photoToFinishedMs}`);
  }
  return rows.join("\n");
}

test("summarizes a passing 100-run timing report", () => {
  const runs = parseTimingCsv(csvWithRuns(95));
  const summary = summarizeTimingRuns(runs);

  expect(runs).toHaveLength(100);
  expect(runs[1].device).toBe("Pixel 7, Android");
  expect(summary).toEqual({
    runs: 100,
    readyToTextUnderOneSecond: 100,
    textToFirstClipUnderFourSeconds: 100,
    photoToFinishedUnderTwentyTwoSeconds: 95,
    photoToFinishedP95Ms: 21_999,
    passed: true,
  });
});

test("fails when any explanation sub-target misses or fewer than 95 total runs meet 22 seconds", () => {
  expect(summarizeTimingRuns(parseTimingCsv(csvWithRuns(94))).passed).toBe(false);
  expect(summarizeTimingRuns(parseTimingCsv(csvWithRuns(100, 1_000))).passed).toBe(false);
  expect(summarizeTimingRuns(parseTimingCsv(csvWithRuns(100, 999, 4_000))).passed).toBe(false);
});

test("rejects duplicate run numbers and malformed timing values", () => {
  const duplicate = "run,device,network,ready_to_text_ms,text_to_first_clip_ms,photo_to_finished_ms\n1,iPhone,Wi-Fi,10,20,30\n1,Android,Wi-Fi,10,20,30";
  const invalid = "run,device,network,ready_to_text_ms,text_to_first_clip_ms,photo_to_finished_ms\n1,iPhone,Wi-Fi,fast,20,30";

  expect(() => parseTimingCsv(duplicate)).toThrow("duplicate run number");
  expect(() => parseTimingCsv(invalid)).toThrow("invalid timings");
});
