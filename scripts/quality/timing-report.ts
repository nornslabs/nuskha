export type TimingRun = {
  run: number;
  device: string;
  network: string;
  readyToTextMs: number;
  textToFirstClipMs: number;
  photoToFinishedMs: number;
};

export type TimingSummary = {
  runs: number;
  readyToTextUnderOneSecond: number;
  textToFirstClipUnderFourSeconds: number;
  photoToFinishedUnderTwentyTwoSeconds: number;
  photoToFinishedP95Ms: number | null;
  passed: boolean;
};

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      fields.push(value.trim());
      value = "";
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("unterminated quoted CSV field");
  fields.push(value.trim());
  return fields;
}

const COLUMNS = [
  "run",
  "device",
  "network",
  "ready_to_text_ms",
  "text_to_first_clip_ms",
  "photo_to_finished_ms",
] as const;

export function parseTimingCsv(csv: string): TimingRun[] {
  const lines = csv.split(/\r?\n/u).filter((line) => line.trim().length > 0);
  if (lines.length < 2) throw new Error("timing CSV needs a header and run rows");
  const header = parseCsvRow(lines[0]);
  if (COLUMNS.some((column, index) => header[index] !== column) || header.length !== COLUMNS.length) {
    throw new Error(`timing CSV header must be: ${COLUMNS.join(",")}`);
  }

  const runIds = new Set<number>();
  return lines.slice(1).map((line, rowIndex) => {
    const row = parseCsvRow(line);
    if (row.length !== COLUMNS.length) throw new Error(`row ${rowIndex + 2} has the wrong number of columns`);
    const [runText, device, network, readyText, textFirstClip, photoFinished] = row;
    const run = Number(runText);
    const timings = [readyText, textFirstClip, photoFinished].map(Number);
    if (!Number.isSafeInteger(run) || run < 1 || runIds.has(run)) {
      throw new Error(`row ${rowIndex + 2} has an invalid or duplicate run number`);
    }
    if (!device || !network || timings.some((time) => !Number.isFinite(time) || time < 0)) {
      throw new Error(`row ${rowIndex + 2} has missing device/network or invalid timings`);
    }
    runIds.add(run);
    return {
      run,
      device,
      network,
      readyToTextMs: timings[0],
      textToFirstClipMs: timings[1],
      photoToFinishedMs: timings[2],
    };
  });
}

export function summarizeTimingRuns(runs: TimingRun[]): TimingSummary {
  const readyToTextUnderOneSecond = runs.filter((run) => run.readyToTextMs < 1_000).length;
  const textToFirstClipUnderFourSeconds = runs.filter((run) => run.textToFirstClipMs < 4_000).length;
  const photoToFinishedUnderTwentyTwoSeconds = runs.filter((run) => run.photoToFinishedMs < 22_000).length;
  const sortedPhotoTimes = runs.map((run) => run.photoToFinishedMs).sort((a, b) => a - b);
  const photoToFinishedP95Ms = runs.length > 0
    ? sortedPhotoTimes[Math.ceil(runs.length * 0.95) - 1]
    : null;
  const passed = runs.length === 100
    && readyToTextUnderOneSecond === 100
    && textToFirstClipUnderFourSeconds === 100
    && photoToFinishedUnderTwentyTwoSeconds >= 95;
  return {
    runs: runs.length,
    readyToTextUnderOneSecond,
    textToFirstClipUnderFourSeconds,
    photoToFinishedUnderTwentyTwoSeconds,
    photoToFinishedP95Ms,
    passed,
  };
}
