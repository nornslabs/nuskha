import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { gateSection } from "@/eval/gate";
import { fakes } from "@/lib/fakes";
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
  dir = await mkdtemp(join(tmpdir(), "eval-gate-test-"));
  lines = [];
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => rm(dir, { recursive: true, force: true }));

/** What the fake classifier says about one photo. */
const seen = (type: string, classification = "matched") => ({ type, classification_status: classification, confidence: 0.9 });

type Group = "prescriptions" | "bills" | "labReports" | "junk";
const PREFIXES: Record<Group, string> = { prescriptions: "rx", bills: "bill", labReports: "lab", junk: "junk" };
const MEDICINE = { name: "Madeupin", strength: "", timesADay: 2, food: "", days: "" };

/** Puts the photos and their labels on disk, and has the fake gate give one answer for each, in the order run. */
async function testSet(groups: Partial<Record<Group, ReturnType<typeof seen>[]>>) {
  const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: "white" } }).png().toBuffer();
  const labels: Record<string, unknown[]> = {};
  const answers: ReturnType<typeof seen>[] = [];
  for (const group of Object.keys(PREFIXES) as Group[]) {
    const names = (groups[group] ?? []).map((answer, index) => {
      answers.push(answer);
      return `${PREFIXES[group]}-0${index + 1}.png`;
    });
    for (const name of names) await writeFile(join(dir, name), photo);
    labels[group] = group === "prescriptions" ? names.map((name) => ({ photo: name, medicines: [MEDICINE] })) : names;
  }
  await writeFile(join(dir, "labels.json"), JSON.stringify(labels));

  let next = 0;
  vi.spyOn(fakeSarvam, "jobResults").mockImplementation(
    async (jobId) => ({ job_id: jobId, result: answers[next++] }) as unknown as Awaited<ReturnType<typeof fakeSarvam.jobResults>>,
  );
}

test("says what happened to each kind of photo, with the sample size", async () => {
  await testSet({
    prescriptions: [seen("prescription"), seen("prescription")],
    bills: [seen("pharmacy_bill"), seen("pharmacy_bill")],
    labReports: [seen("lab_report")],
    junk: [seen("other", "unmatched"), seen("other"), seen("other", "mixed")],
  });

  const table = await gateSection.run(context());

  expect(table).toContain("| Kind of photo | Photos | Accepted | Stopped | Stopped and named | No answer |");
  expect(table).toContain("| Prescriptions | 2 | 2 | 0 | – | 0 |");
  expect(table).toContain("| Pharmacy bills | 2 | 0 | 2 | 2 | 0 |");
  expect(table).toContain("| Lab reports | 1 | 0 | 1 | 1 | 0 |");
  expect(table).toContain("| Blank, blurred or random | 3 | 0 | 3 | – | 0 |");
  expect(printed()).toBe("");
});

test("says which photos the gate got wrong, including one stopped without its name", async () => {
  await testSet({
    prescriptions: [seen("lab_report")],
    bills: [seen("prescription"), seen("other")],
    labReports: [seen("pharmacy_bill")],
    junk: [seen("prescription")],
  });

  const table = await gateSection.run(context());

  expect(table).toContain("| Prescriptions | 1 | 0 | 1 | – | 0 |");
  expect(table).toContain("| Pharmacy bills | 2 | 1 | 1 | 0 | 0 |");
  expect(table).toContain("| Lab reports | 1 | 0 | 1 | 0 | 0 |");
  expect(table).toContain("| Blank, blurred or random | 1 | 1 | 0 | – | 0 |");
  expect(lines).toEqual([
    "Wrong: rx-01: stopped",
    "Wrong: bill-01: accepted",
    "Wrong: bill-02: stopped, but not as a pharmacy bill",
    "Wrong: lab-01: stopped, but not as a lab report",
    "Wrong: junk-01: accepted",
  ]);
});

test("stops at the gate, so nothing is spent on reading, and leaves nothing behind", async () => {
  await testSet({ prescriptions: [seen("prescription")], bills: [seen("pharmacy_bill")] });

  await gateSection.run(context());

  const operations = fakes.sarvamCalls().map(({ operation }) => operation);
  expect(operations.filter((operation) => operation === "classify")).toHaveLength(2);
  expect(operations).not.toContain("extract");
  expect(await fakeStorage.list("")).toEqual([]);
});

test("does not count a gate that never answered as stopping the photo", async () => {
  // The first photo's job never starts, so the bill's is the first result asked for.
  await testSet({ prescriptions: [seen("pharmacy_bill")], bills: [seen("pharmacy_bill")] });
  fakes.sarvamFail("classify", new Error("Sarvam is down"));

  const table = await gateSection.run(context());

  expect(table).toContain("| Prescriptions | 1 | 0 | 0 | – | 1 |");
  expect(table).toContain("| Pharmacy bills | 1 | 0 | 1 | 1 | 0 |");
  expect(printed()).toContain("rx-01: the gate gave no answer");
});

test("spends nothing when a gate photo is missing or carries a name", async () => {
  await testSet({ prescriptions: [seen("prescription")], bills: [seen("pharmacy_bill")] });
  await rm(join(dir, "bill-01.png"));
  await expect(gateSection.run(context())).rejects.toThrow("bill-01.png");

  const named = { prescriptions: [{ photo: "rx-01.png", medicines: [MEDICINE] }], junk: ["someone.png"] };
  await writeFile(join(dir, "labels.json"), JSON.stringify(named));
  await expect(gateSection.run(context())).rejects.toThrow("junk-01.jpg");

  expect(fakes.sarvamCalls()).toEqual([]);
});
