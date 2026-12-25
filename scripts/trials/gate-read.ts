import { jobResults, jobStatus, startGate, startRead } from "@/lib/sarvam/calls";
import { timed, type TrialContext } from "./context";
import { findSample, PHOTO_TYPES, writeOutput } from "./files";

/** R4.9. Trial copy: config/classify-categories.json belongs to the scan phase. */
const CATEGORIES = [
  { type: "prescription", description: "A doctor's list of medicines for a patient, with how to take them." },
  { type: "pharmacy_bill", description: "A shop's bill for medicines bought, with prices and totals." },
  { type: "lab_report", description: "Test results with measured values and reference ranges." },
  { type: "discharge_summary", description: "A hospital's account of a stay, written when the patient leaves." },
  { type: "other", description: "Anything else." },
];

/** R4.12: the Medicine shape, read from the paper only. No patient name. */
const FIELDS = {
  name: "Medicine name as written",
  generic_name: "Generic name, only if written",
  strength: "Strength as written",
  form: "Tablet, syrup and so on",
  dose: "Amount taken each time",
  frequency: "How often, exactly as written, for example 1-0-1",
  food_timing: "Before or after food",
  days: "For how many days",
  instructions: "Any other instruction written for this medicine",
  original_line: "The whole line as written",
};

const SCHEMA = JSON.stringify({
  type: "object",
  properties: {
    medicines: {
      type: "array",
      description: "One entry for each medicine written on the paper",
      items: {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(FIELDS).map(([field, description]) => [field, { type: "string", description }]),
        ),
      },
    },
  },
});

const FINISHED = ["completed", "partially_completed", "failed", "rejected", "cancelled"];

export type Polling = { intervalMs: number; timeoutMs: number };
const POLLING: Polling = { intervalMs: 2_000, timeoutMs: 180_000 };

async function waitForJob(jobId: string, { intervalMs, timeoutMs }: Polling) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await jobStatus(jobId);
    if (FINISHED.includes(job.status)) return job;
    if (Date.now() > deadline) throw new Error(`job ${jobId} still ${job.status} after ${timeoutMs}ms`);
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

async function runJob(
  step: "gate" | "read",
  start: () => Promise<{ job_id: string }>,
  { outputDir, log }: TrialContext,
  polling: Polling,
) {
  const submitted = await timed(start);
  log(`${step}: submit ${submitted.ms}ms`);
  const { job_id } = submitted.result;

  const waited = await timed(() => waitForJob(job_id, polling));
  const { status, error } = waited.result;
  log(`${step}: processing ${waited.ms}ms, status ${status}`);
  if (status !== "completed" && status !== "partially_completed") {
    throw new Error(`${step} job ${status}${error?.code ? ` (${error.code})` : ""}`);
  }

  const fetched = await timed(() => jobResults(job_id));
  const path = await writeOutput(outputDir, `${step}.json`, JSON.stringify(fetched.result, null, 2));
  log(`${step}: results ${fetched.ms}ms, saved to ${path}`);
  log(`${step}: total ${submitted.ms + waited.ms + fetched.ms}ms`);
  return fetched.result;
}

export async function gateAndRead(context: TrialContext, polling: Polling = POLLING): Promise<void> {
  const photo = await findSample(context.samplesDir, PHOTO_TYPES);

  const gate = await runJob("gate", () => startGate({ file: [photo], request: {
    config: { categories: CATEGORIES, unmatched_behavior: "other" },
  } }), context, polling);
  const decision = "result" in gate ? (gate.result as { type?: string; classification_status?: string }) : {};
  // Only our own category names are printed: the rest of the result may quote the paper.
  const known = CATEGORIES.find(({ type }) => type === decision.type)?.type ?? "none";
  context.log(`gate: decided ${known}`);

  await runJob("read", () => startRead({ file: [photo], schema: SCHEMA }), context, polling);
}
