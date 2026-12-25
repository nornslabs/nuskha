import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { errorCode } from "@/lib/errors";
import { loadLabels, type Labels } from "./labels";
import { pairLines } from "./pair";
import { scanPhoto, type Scanned } from "./scan";
import { DETAILS, missed, score, type Detail, type Outcome, type Scored } from "./score";
import type { EvalContext, EvalSection } from "./section";

const TITLES: Record<Detail, string> = {
  name: "Name",
  strength: "Strength",
  timesADay: "Times a day",
  food: "Food",
  days: "Days",
};

type Prescription = Labels["prescriptions"][number];
type Reading = {
  lines: Scored[];
  extra: number;
  gateStopped: boolean;
  /** Printed: says where it is wrong, never what either side says. */
  notes: string[];
  /** Written to `outputDir` only. */
  details: string[];
};

const count = (number: number, word: string) => `${number} ${word}${number === 1 ? "" : "s"}`;

function marked(id: string, prescription: Prescription, scanned: Scanned): Reading {
  const { lines, extra } = pairLines(prescription.medicines, scanned.result.medicines);
  const scored = lines.map(({ label, medicine }) => (medicine ? score(label, medicine) : missed(label)));
  const notes: string[] = [];
  const details: string[] = [];

  scored.forEach((line, index) => {
    const wrong = DETAILS.filter((detail) => line[detail].outcome === "wrong");
    if (wrong.length === 0) return;
    const what = lines[index].medicine ? wrong.map((detail) => TITLES[detail].toLowerCase()).join(", ") : "missed";
    notes.push(`Wrong: ${id} line ${index + 1}: ${what}`);
    for (const detail of wrong) {
      const { paper, app } = line[detail];
      details.push(`${id} line ${index + 1}, ${TITLES[detail].toLowerCase()}: paper ${paper || "nothing"}, app ${app}`);
    }
  });
  if (extra > 0) {
    notes.push(`Wrong: ${id}: listed ${count(extra, "medicine")} that ${extra === 1 ? "is" : "are"} not on the paper`);
  }
  return { lines: scored, extra, gateStopped: scanned.gateStopped, notes, details };
}

/** Null when the app could not read the photo, so that nothing was claimed about it. */
async function readPrescription(prescription: Prescription, { dir, pollMs, log }: EvalContext): Promise<Reading | null> {
  const id = prescription.photo.replace(/\.\w+$/, "");
  try {
    const data = new Uint8Array(await readFile(join(dir, prescription.photo)));
    const scanned = await scanPhoto({ data, name: prescription.photo, language: prescription.language }, pollMs);
    if (scanned.result.status === "ready") return marked(id, prescription, scanned);
    log(`${id}: could not be read (scan ${scanned.result.status})`);
  } catch (error) {
    log(`${id}: could not be read (${errorCode(error)})`);
  }
  return null;
}

function table(prescriptions: Prescription[], readings: (Reading | null)[]): string {
  const read = readings.filter((reading) => reading !== null);
  const lines = read.flatMap((reading) => reading.lines);
  const labelled = prescriptions.reduce((total, { medicines }) => total + medicines.length, 0);
  const tally = (detail: Detail, outcome: Outcome) => lines.filter((line) => line[detail].outcome === outcome).length;
  const row = (title: string, details: readonly Detail[]) => {
    const [correct, notClear, wrong] = (["correct", "notClear", "wrong"] as const).map((outcome) =>
      details.reduce((total, detail) => total + tally(detail, outcome), 0),
    );
    return `| ${title} | ${correct} | ${notClear} | **${wrong}** |`;
  };

  const unread = prescriptions.length - read.length;
  const stopped = read.filter((reading) => reading.gateStopped).length;
  const extra = read.reduce((total, reading) => total + reading.extra, 0);

  return [
    "### Reading",
    "",
    `${count(prescriptions.length, "prescription")}, ${count(labelled, "medicine line")}.`,
    ...(unread
      ? [`Not read at all, so not counted below: ${count(unread, "prescription")} (${count(labelled - lines.length, "medicine line")}).`]
      : []),
    ...(stopped
      ? [`The gate stopped ${stopped} of these prescriptions; ${stopped === 1 ? "it was" : "they were"} read after "Read it anyway".`]
      : []),
    "",
    '| Detail | Correct | Said "not clear" | **Wrong** |',
    "| --- | ---: | ---: | ---: |",
    ...DETAILS.map((detail) => row(TITLES[detail], [detail])),
    row("All details", DETAILS),
    "",
    `Medicines the app listed that are not on the paper: **${extra}**`,
  ].join("\n");
}

async function run(context: EvalContext): Promise<string> {
  const { dir, outputDir, log } = context;
  const { prescriptions } = await loadLabels(dir);
  // Every photo is opened before the first call, so a typing slip costs no credits.
  await Promise.all(prescriptions.map(({ photo }) => readFile(join(dir, photo))));

  // One at a time, which stays inside Sarvam's rate limits.
  const readings: (Reading | null)[] = [];
  for (const prescription of prescriptions) readings.push(await readPrescription(prescription, context));

  readings.flatMap((reading) => reading?.notes ?? []).forEach(log);
  const details = readings.flatMap((reading) => reading?.details ?? []);
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, "reading.md"), `${["# Wrong values (never publish)", "", ...details].join("\n")}\n`);
  return table(prescriptions, readings);
}

export const readingSection: EvalSection = {
  needs: ["SARVAM_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "BLOB_READ_WRITE_TOKEN"],
  run,
};
