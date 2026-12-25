import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SarvamAIError } from "sarvamai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakes } from "@/lib/fakes";
import { fakeSarvam } from "@/lib/fakes/sarvam";
import { findSample, OUTPUT_DIR, PHOTO_TYPES } from "@/scripts/trials/files";
import { gateAndRead } from "@/scripts/trials/gate-read";
import { transcribeRecording } from "@/scripts/trials/listen";
import { speakAllLanguages } from "@/scripts/trials/speak";
import { runTrials } from "@/scripts/trials/trials";

const SECRET_TEXT = "Tab Madeupin 500mg 1-0-1";

let dir: string;
let lines: string[];
const context = () => ({ samplesDir: dir, outputDir: join(dir, "out"), log: (line: string) => lines.push(line) });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "trials-test-"));
  lines = [];
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => rm(dir, { recursive: true, force: true }));

test("times each step of gate and read, and keeps what the paper says out of the terminal", async () => {
  await writeFile(join(dir, "Asha Rao.jpg"), "photo");
  vi.spyOn(fakeSarvam, "jobResults").mockResolvedValue({
    job_id: "job",
    status: "completed",
    result: { type: "prescription", reasoning: SECRET_TEXT },
  } as Awaited<ReturnType<typeof fakeSarvam.jobResults>>);

  await gateAndRead(context(), { intervalMs: 0, timeoutMs: 1_000 });

  const printed = lines.join("\n");
  for (const step of ["gate", "read"]) {
    for (const part of ["submit", "processing", "results", "total"]) {
      expect(printed).toMatch(new RegExp(`${step}: ${part} \\d+ms`));
    }
  }
  expect(printed).toContain("gate: decided prescription");
  expect(printed).not.toContain("Madeupin");
  expect(await readFile(join(dir, "out/gate.json"), "utf8")).toContain(SECRET_TEXT);
  const [gate] = fakes.sarvamCalls();
  expect(JSON.stringify(gate.request)).not.toContain("Asha");
});

test("stops when a job fails", async () => {
  await writeFile(join(dir, "p.png"), "photo");
  vi.spyOn(fakeSarvam, "jobStatus").mockResolvedValue({
    job_id: "job",
    status: "failed",
    usage: {},
    created_at: "",
    updated_at: "",
  });

  await expect(gateAndRead(context())).rejects.toThrow("gate job failed");
});

test("speaks all 11 languages and carries on past a voice that fails", async () => {
  vi.spyOn(fakeSarvam, "speak").mockImplementation(async (request) => {
    if (request.language_code === "od-IN") throw new SarvamAIError({ statusCode: 400 });
    return { audios: [Buffer.from("audio").toString("base64")] };
  });

  await expect(speakAllLanguages(context())).rejects.toThrow("no audio for od-IN");

  expect(await readdir(join(dir, "out/speak"))).toHaveLength(10);
  expect(lines).toHaveLength(11);
});

test("writes the transcript to a file and not the terminal", async () => {
  await writeFile(join(dir, "recording.m4a"), "sound");
  vi.spyOn(fakeSarvam, "transcribe").mockResolvedValue({ request_id: "r", transcript: SECRET_TEXT });

  await transcribeRecording(context());

  expect(lines.join()).not.toContain("Madeupin");
  expect(await readFile(join(dir, "out/listen.json"), "utf8")).toContain(SECRET_TEXT);
});

test("asks for exactly one sample", async () => {
  await expect(findSample(join(dir, "none"), PHOTO_TYPES)).rejects.toThrow("found 0");
  await writeFile(join(dir, "a.jpg"), "1");
  await writeFile(join(dir, "b.jpg"), "2");
  await expect(findSample(dir, PHOTO_TYPES)).rejects.toThrow("found 2");
});

test("refuses to run against the fakes", async () => {
  await expect(runTrials([], context())).rejects.toThrow("NUSKHA_FAKES");
});

test("names the missing settings before calling anything", async () => {
  vi.stubEnv("NUSKHA_FAKES", "");
  vi.stubEnv("SARVAM_API_KEY", "");

  expect(await runTrials(["speak"], context())).toBe(false);

  expect(lines).toEqual(["speak: FAILED: set SARVAM_API_KEY in .env.local"]);
});

test("keeps samples and trial output out of git", () => {
  const ignored = execFileSync("git", ["check-ignore", "samples/p.jpg", `${OUTPUT_DIR}/gate.json`]);

  expect(ignored.toString().trim().split("\n")).toHaveLength(2);
});
