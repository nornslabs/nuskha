import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readingSection } from "@/eval/reading";
import { fakes } from "@/lib/fakes";
import { fakeDatabase } from "@/lib/fakes/database";
import { fakeSarvam } from "@/lib/fakes/sarvam";
import { fakeStorage } from "@/lib/fakes/storage";

let dir: string;
let lines: string[];
const context = () => ({
  dir,
  outputDir: join(dir, "out"),
  log: (line: string) => lines.push(line),
  pollMs: 0,
});
const printed = () => lines.join("\n");

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "eval-test-"));
  lines = [];
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => rm(dir, { recursive: true, force: true }));

/** A hand label. Every name here is made up. */
const label = (changes: object = {}) => ({
  name: "Madeupin",
  strength: "500 mg",
  timesADay: "1-0-1",
  food: "after",
  days: 5,
  ...changes,
});

/** What Sarvam reads off one line, every value at the same confidence. */
const read = (changes: Record<string, string> = {}, confidences: Record<string, number> = {}) => {
  const values: Record<string, string> = {
    name: "Madeupin",
    strength: "500mg",
    frequency: "1-0-1",
    food_timing: "PC",
    days: "5 days",
    ...changes,
  };
  return {
    values,
    scores: Object.fromEntries(Object.keys(values).map((key) => [key, { confidence: confidences[key] ?? 0.9 }])),
  };
};

/** Puts photos and their labels on disk, and has the fake read `answers[i]` off the i-th photo. */
async function testSet(prescriptions: { labels: object[]; reads: ReturnType<typeof read>[] }[]) {
  const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: "white" } }).png().toBuffer();
  const entries = prescriptions.map(({ labels }, index) => ({ photo: `rx-0${index + 1}.png`, medicines: labels }));
  await mkdir(dir, { recursive: true });
  for (const entry of entries) await writeFile(join(dir, entry.photo), photo);
  await writeFile(join(dir, "labels.json"), JSON.stringify({ prescriptions: entries }));

  let next = 0;
  const jobResults = fakeSarvam.jobResults;
  vi.spyOn(fakeSarvam, "jobResults").mockImplementation(async (jobId, options) => {
    if (jobId !== "fake-read-job") return jobResults(jobId, options);
    const { reads } = prescriptions[next++];
    return {
      job_id: jobId,
      result: { medicines: reads.map((line) => line.values) },
      annotations: { medicines: reads.map((line) => line.scores) },
    } as unknown as Awaited<ReturnType<typeof jobResults>>;
  });
}

test("counts every detail the app read as written, with the sample size", async () => {
  await testSet([
    { labels: [label()], reads: [read()] },
    {
      labels: [label({ name: "Fakemol", timesADay: 2, food: "before" })],
      reads: [read({ name: "Tab. FAKEMOL", frequency: "BD", food_timing: "before food" })],
    },
  ]);

  const table = await readingSection.run(context());

  expect(table).toContain("2 prescriptions, 2 medicine lines");
  for (const detail of ["Name", "Strength", "Times a day", "Food", "Days"]) {
    expect(table).toContain(`| ${detail} | 2 | 0 | **0** |`);
  }
});

test("scores a confident misreading as Wrong, and says where without quoting the paper", async () => {
  await testSet([
    {
      labels: [label(), label({ name: "Fakemol" })],
      reads: [read(), read({ name: "Fakemol", frequency: "0-1-1", days: "15 days" })],
    },
  ]);

  const table = await readingSection.run(context());

  expect(table).toContain("| Times a day | 1 | 0 | **1** |");
  expect(table).toContain("| Days | 1 | 0 | **1** |");
  expect(table).toContain("| All details | 8 | 0 | **2** |");
  expect(printed()).toContain("Wrong: rx-01 line 2: times a day, days");
  expect(table + printed()).not.toContain("Fakemol");
  const details = await readFile(join(dir, "out/reading.md"), "utf8");
  expect(details).toContain("rx-01 line 2, times a day: paper 1-0-1, app 0-1-1");
});

test("does not count a value the app flagged or left empty as Wrong", async () => {
  await testSet([
    {
      labels: [label()],
      // A shaky name, no strength, and days too faint to trust at all.
      reads: [read({ name: "Madeupan", strength: "" }, { name: 0.5, days: 0.2 })],
    },
  ]);

  const table = await readingSection.run(context());

  expect(table).toContain("| Name | 0 | 1 | **0** |");
  expect(table).toContain("| Strength | 0 | 1 | **0** |");
  expect(table).toContain("| Days | 0 | 1 | **0** |");
});

test("accepts silence for what is not on the paper", async () => {
  await testSet([
    { labels: [label({ strength: "", food: "", days: "" })], reads: [read({ strength: "", food_timing: "", days: "", frequency: "1-0-1" })] },
  ]);

  const table = await readingSection.run(context());

  expect(table).toContain("| All details | 5 | 0 | **0** |");
});

test("counts any confident value for something unreadable as Wrong", async () => {
  await testSet([
    { labels: [label({ strength: "?", days: "?" })], reads: [read({}, { days: 0.5 })] },
  ]);

  const table = await readingSection.run(context());

  expect(table).toContain("| Strength | 0 | 0 | **1** |");
  expect(table).toContain("| Days | 0 | 1 | **0** |");
});

test("counts morning and night boxes as Wrong when the paper gives no times", async () => {
  await testSet([{ labels: [label({ timesADay: 2 }), label({ name: "Fakemol" })], reads: [read(), read({ name: "Fakemol", frequency: "BD" })] }]);

  const table = await readingSection.run(context());

  expect(table).toContain("| Times a day | 0 | 0 | **2** |");
});

test("pairs lines by name, so a missed or invented medicine does not shift the rest", async () => {
  await testSet([
    {
      labels: [label(), label({ name: "Fakemol", strength: "10 mg" }), label({ name: "Notrealin" })],
      reads: [read({ name: "Notrealin" }), read()],
    },
    { labels: [label()], reads: [read(), read({ name: "Inventol" })] },
  ]);

  const table = await readingSection.run(context());

  expect(table).toContain("2 prescriptions, 4 medicine lines");
  expect(table).toContain("| Name | 3 | 0 | **1** |");
  expect(table).toContain("| All details | 15 | 0 | **5** |");
  expect(table).toContain("Medicines the app listed that are not on the paper: **1**");
  expect(printed()).toContain("Wrong: rx-01 line 2: missed");
  expect(printed()).toContain("Wrong: rx-02: listed 1 medicine that is not on the paper");
});

test("reads past a gate that stops a prescription, and says so", async () => {
  await testSet([{ labels: [label()], reads: [read()] }]);
  fakes.sarvamJobResult("fake-gate-job", { result: { type: "lab_report", classification_status: "matched", confidence: 0.9 } });

  const table = await readingSection.run(context());

  expect(table).toContain("| All details | 5 | 0 | **0** |");
  expect(table).toContain('The gate stopped 1 of these prescriptions; it was read after "Read it anyway".');
});

test("leaves a prescription that could not be read out of the counts, in plain sight", async () => {
  await testSet([{ labels: [label(), label({ name: "Fakemol" })], reads: [read()] }, { labels: [label()], reads: [read()] }]);
  fakes.sarvamFail("extract", new Error("Sarvam is down"));

  const table = await readingSection.run(context());

  expect(table).toContain("2 prescriptions, 3 medicine lines");
  expect(table).toContain("Not read at all, so not counted below: 1 prescription (2 medicine lines).");
  expect(printed()).toContain("rx-01: could not be read");
});

test("leaves nothing of a photo behind in the app", async () => {
  await testSet([{ labels: [label()], reads: [read()] }]);
  const deleted = vi.spyOn(fakeDatabase, "deletePrescription");

  await readingSection.run(context());

  expect(deleted).toHaveBeenCalledOnce();
  expect(await fakeStorage.list("")).toEqual([]);
});

test("spends nothing when the labels or a photo are not right", async () => {
  await testSet([{ labels: [label()], reads: [read()] }]);
  await rm(join(dir, "rx-01.png"));
  await expect(readingSection.run(context())).rejects.toThrow("rx-01.png");

  const withName = { prescriptions: [{ photo: "rx-01.png", patient: "Someone", medicines: [label()] }] };
  await writeFile(join(dir, "labels.json"), JSON.stringify(withName));
  await expect(readingSection.run(context())).rejects.toThrow("patient");

  expect(fakes.sarvamCalls()).toEqual([]);
});
