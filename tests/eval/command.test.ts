import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, test, vi } from "vitest";
import { runEvaluation } from "@/eval/command";
import { parseLabels } from "@/eval/labels";

const lines: string[] = [];
const context = { dir: "none", outputDir: "none", log: (line: string) => lines.push(line), pollMs: 0 };

test("refuses to run against the fakes, whose numbers would look real and mean nothing", async () => {
  vi.stubEnv("NUSKHA_FAKES", "1");

  await expect(runEvaluation([], context)).rejects.toThrow("NUSKHA_FAKES");
});

test("names the missing settings before calling anything", async () => {
  lines.length = 0;
  vi.stubEnv("NUSKHA_FAKES", "");
  for (const name of ["SARVAM_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "BLOB_READ_WRITE_TOKEN"]) {
    vi.stubEnv(name, "");
  }

  expect(await runEvaluation(["reading"], context)).toBe(false);

  expect(lines).toEqual([
    "reading: FAILED: set SARVAM_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BLOB_READ_WRITE_TOKEN in .env.local",
  ]);
});

test("names the tables it has when asked for one it has not", async () => {
  vi.stubEnv("NUSKHA_FAKES", "");

  await expect(runEvaluation(["spelling"], context)).rejects.toThrow("choose from reading");
});

test("has an example of the label format that is itself valid", async () => {
  const { prescriptions } = parseLabels(await readFile("eval/labels.example.json", "utf8"));

  expect(prescriptions.length).toBeGreaterThan(0);
});

test("keeps the test photos and anything quoting them out of git", () => {
  const paths = ["samples/eval/rx-01.jpg", "samples/eval/labels.json", "eval/rx-01.jpg", "eval/photos/rx-01.HEIC", "eval/rx-01.pdf", ".cache/eval/reading.md"];

  const ignored = execFileSync("git", ["check-ignore", ...paths]).toString().trim().split("\n");

  expect(ignored).toEqual(paths);
});

test("has gate and speed tables beside the reading one", async () => {
  vi.stubEnv("NUSKHA_FAKES", "");

  await expect(runEvaluation(["spelling"], context)).rejects.toThrow("choose from reading, gate, speed, ask");
});
