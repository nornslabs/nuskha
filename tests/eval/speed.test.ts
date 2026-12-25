import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { speedSection } from "@/eval/speed";
import { fakes } from "@/lib/fakes";
import { fakeSarvam } from "@/lib/fakes/sarvam";
import { fakeStorage } from "@/lib/fakes/storage";

let dir: string;
let lines: string[];
/** Milliseconds on the clock the runs are timed by, moved only by the fake services. */
let clock: number;
const context = () => ({
  dir,
  outputDir: join(dir, "out"),
  log: (line: string) => lines.push(line),
  pollMs: 0,
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "eval-speed-test-"));
  lines = [];
  clock = 0;
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => rm(dir, { recursive: true, force: true }));

async function testSet(count: number) {
  const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: "white" } }).png().toBuffer();
  const medicine = { name: "Madeupin", strength: "", timesADay: 2, food: "", days: "" };
  const prescriptions = Array.from({ length: count }, (_, index) => ({ photo: `rx-0${index + 1}.png`, medicines: [medicine] }));
  for (const { photo: name } of prescriptions) await writeFile(join(dir, name), photo);
  await writeFile(join(dir, "labels.json"), JSON.stringify({ prescriptions }));
}

/** Has the i-th read take `seconds[i]`, or fail where that is null. */
function readsTake(seconds: (number | null)[]) {
  const extract = fakeSarvam.extract;
  let next = 0;
  vi.spyOn(fakeSarvam, "extract").mockImplementation(async (...request) => {
    const taken = seconds[next++];
    if (taken === null) throw new Error("Sarvam is down");
    clock += taken * 1_000;
    return extract(...request);
  });
}

/** Has the read find one made-up medicine, so that there is something to explain. */
function readsFindAMedicine() {
  const jobResults = fakeSarvam.jobResults;
  vi.spyOn(fakeSarvam, "jobResults").mockImplementation(async (jobId, options) => {
    if (jobId !== "fake-read-job") return jobResults(jobId, options);
    return {
      job_id: jobId,
      result: { medicines: [{ name: "Madeupin", frequency: "BD" }] },
      annotations: { medicines: [{ name: { confidence: 0.9 }, frequency: { confidence: 0.9 } }] },
    } as unknown as Awaited<ReturnType<typeof jobResults>>;
  });
}

test("times ten runs and prints the median, the slowest and the number of runs", async () => {
  await testSet(3);
  readsTake([4, 9, 1, 7, 2, 10, 3, 8, 6, 5]);

  const table = await speedSection.run(context());

  expect(table).toContain("| Runs | Finished | Failed | Median | Slowest |");
  expect(table).toContain("| 10 | 10 | 0 | 5.5 s | 10.0 s |");
  expect(table).toContain("| 1 | rx-01 | 4.0 s |");
  expect(table).toContain("| 4 | rx-01 | 7.0 s |");
  expect(table).toContain("| 10 | rx-01 | 5.0 s |");
  expect(table).toContain("| 9 | rx-03 | 6.0 s |");
  expect(lines).toEqual([]);
});

test("times each run until the explanation is there, and leaves nothing behind", async () => {
  await testSet(1);
  readsFindAMedicine();
  const chat = fakeSarvam.chat;
  vi.spyOn(fakeSarvam, "chat").mockImplementation(async (...request) => {
    clock += 1_500;
    return chat(...request);
  });

  const table = await speedSection.run(context());

  // The fake's empty reply is asked for twice, then the app's fixed sentences are used.
  expect(table).toContain("| 10 | 10 | 0 | 3.0 s | 3.0 s |");
  expect(await fakeStorage.list("")).toEqual([]);
});

test("shows a failed run as failed, and counts it as slower than any that finished", async () => {
  await testSet(1);
  readsTake([2, 3, null, 4, 5, 6, 7, 8, 9, 10]);

  const table = await speedSection.run(context());

  expect(table).toContain("| 10 | 9 | 1 | 6.5 s | failed |");
  expect(table).toContain("| 3 | rx-01 | failed |");
  expect(lines).toEqual(["Run 3 (rx-01): failed (scan failed)"]);
});

test("has no median to give when half of the runs failed", async () => {
  await testSet(1);
  readsTake([1, 2, 3, 4, 5, null, null, null, null, null]);

  const table = await speedSection.run(context());

  expect(table).toContain("| 10 | 5 | 5 | failed | failed |");
});

test("counts a run whose explanation failed as failed", async () => {
  await testSet(1);
  readsFindAMedicine();
  fakes.sarvamFail("chat", new Error("Sarvam is down"));

  const table = await speedSection.run(context());

  expect(table).toContain("| 10 | 9 | 1 |");
  expect(table).toContain("| 1 | rx-01 | failed |");
  expect(await fakeStorage.list("")).toEqual([]);
});

test("asks after a scan at once and then at intervals, as the app does", async () => {
  await testSet(1);
  const timeouts = vi.spyOn(globalThis, "setTimeout");

  await speedSection.run({ ...context(), pollMs: 7 });

  // Four polls take a fake scan to the end, with a wait between each two.
  expect(timeouts.mock.calls.filter(([, delay]) => delay === 7)).toHaveLength(30);
});
