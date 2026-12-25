import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { errorCode } from "@/lib/errors";
import { explainPrescription } from "@/lib/explain/workflow";
import { loadLabels, type Labels } from "./labels";
import { scanPhoto } from "./scan";
import type { EvalContext, EvalSection } from "./section";

const RUNS = 10;
/** A failed run never finishes, so it ranks behind every run that did. */
const FAILED = Number.POSITIVE_INFINITY;

type Prescription = Labels["prescriptions"][number];
type Run = { number: number; id: string; ms: number; gateStopped: boolean };

/** From the photo being sent to the explanation being there (spec 05, "Speed"). */
async function timeRun(number: number, prescription: Prescription, { dir, pollMs, log }: EvalContext): Promise<Run> {
  const { photo: name, language } = prescription;
  const id = name.replace(/\.\w+$/, "");
  const failed = (why: string): Run => {
    log(`Run ${number} (${id}): failed (${why})`);
    return { number, id, ms: FAILED, gateStopped: false };
  };
  try {
    const data = new Uint8Array(await readFile(join(dir, name)));
    const started = performance.now();
    let ms: number | null = null;
    const { result, gateStopped } = await scanPhoto({ data, name, language }, pollMs, {
      onReady: async (scanId, secret) => {
        const explanation = await explainPrescription(scanId, secret);
        if (explanation?.status === "ready") ms = performance.now() - started;
      },
    });
    if (result.status !== "ready") return failed(`scan ${result.status}`);
    if (ms === null) return failed("no explanation");
    return { number, id, ms, gateStopped };
  } catch (error) {
    return failed(errorCode(error));
  }
}

const shown = (ms: number) => (ms === FAILED ? "failed" : `${(ms / 1_000).toFixed(1)} s`);

/** The mean of the two middle runs, or the middle one: failed if either of them is. */
function median(sorted: number[]): number {
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
}

function table(runs: Run[]): string {
  const sorted = runs.map(({ ms }) => ms).sort((a, b) => a - b);
  const failed = sorted.filter((ms) => ms === FAILED).length;
  const stopped = runs.filter((run) => run.gateStopped).length;
  return [
    "### Speed",
    "",
    "From sending the photo to the explanation being ready, without voice. Timed on the computer that ran the evaluation, so a phone's upload is not in it.",
    "A failed run stays in the figures, as slower than any run that finished.",
    ...(stopped
      ? [`The gate stopped ${stopped} of these runs; ${stopped === 1 ? "it was" : "they were"} continued at once with "Read it anyway".`]
      : []),
    "",
    "| Runs | Finished | Failed | Median | Slowest |",
    "| ---: | ---: | ---: | ---: | ---: |",
    `| ${runs.length} | ${runs.length - failed} | ${failed} | ${shown(median(sorted))} | ${shown(sorted[sorted.length - 1])} |`,
    "",
    "| Run | Photo | Time |",
    "| ---: | --- | ---: |",
    ...runs.map((run) => `| ${run.number} | ${run.id} | ${shown(run.ms)} |`),
  ].join("\n");
}

async function run(context: EvalContext): Promise<string> {
  const { prescriptions } = await loadLabels(context.dir);
  // One at a time, so that no run waits on another. With fewer photos than runs, they come round again.
  const runs: Run[] = [];
  for (let index = 0; index < RUNS; index += 1) {
    runs.push(await timeRun(index + 1, prescriptions[index % prescriptions.length], context));
  }
  return table(runs);
}

export const speedSection: EvalSection = {
  needs: ["SARVAM_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "BLOB_READ_WRITE_TOKEN"],
  run,
};
