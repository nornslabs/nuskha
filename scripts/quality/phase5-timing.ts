import { readFile } from "node:fs/promises";
import { parseTimingCsv, summarizeTimingRuns } from "./timing-report";

const csvPath = process.argv[2];
if (!csvPath) {
  console.error("Usage: pnpm phase5:timing <results.csv>");
  process.exitCode = 2;
} else {
  try {
    const csv = await readFile(csvPath, "utf8");
    const summary = summarizeTimingRuns(parseTimingCsv(csv));
    console.log(`Runs: ${summary.runs}`);
    console.log(`Ready to text under 1 second: ${summary.readyToTextUnderOneSecond}/${summary.runs}`);
    console.log(`Text to first clip under 4 seconds: ${summary.textToFirstClipUnderFourSeconds}/${summary.runs}`);
    console.log(`Photo to finished result under 22 seconds: ${summary.photoToFinishedUnderTwentyTwoSeconds}/${summary.runs}`);
    console.log(`Photo to finished p95: ${summary.photoToFinishedP95Ms ?? "not available"} ms`);
    console.log(`Timing criteria: ${summary.passed ? "PASS" : "NOT MET"}`);
    if (!summary.passed) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "could not read timing results");
    process.exitCode = 2;
  }
}
