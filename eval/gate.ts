import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { errorCode } from "@/lib/errors";
import { TEXT } from "@/lib/text";
import { loadLabels, type Labels } from "./labels";
import { scanPhoto } from "./scan";
import type { EvalContext, EvalSection } from "./section";

type Kind = {
  title: string;
  photos(labels: Labels): string[];
  shouldPass: boolean;
  /** What the app must call it when it stops it. */
  calledBy?: string;
};

const KINDS: readonly Kind[] = [
  { title: "Prescriptions", photos: ({ prescriptions }) => prescriptions.map(({ photo }) => photo), shouldPass: true },
  { title: "Pharmacy bills", photos: ({ bills }) => bills, shouldPass: false, calledBy: "a pharmacy bill" },
  { title: "Lab reports", photos: ({ labReports }) => labReports, shouldPass: false, calledBy: "a lab report" },
  { title: "Blank, blurred or random", photos: ({ junk }) => junk, shouldPass: false },
];

type Happened = "accepted" | "stopped" | "named" | "noAnswer";

/** Printed for the photo, or null when the gate did what it should. */
function wrong(kind: Kind, happened: Happened): string | null {
  if (happened === "noAnswer") return null;
  if (happened === "accepted") return kind.shouldPass ? null : "accepted";
  if (kind.shouldPass) return "stopped";
  return kind.calledBy && happened !== "named" ? `stopped, but not as ${kind.calledBy}` : null;
}

async function atGate(id: string, photo: string, kind: Kind, { dir, pollMs, log }: EvalContext): Promise<Happened> {
  try {
    const data = new Uint8Array(await readFile(join(dir, photo)));
    const { result, gateStopped } = await scanPhoto({ data, name: photo, language: "en-IN" }, pollMs, { stopAtGate: true });
    if (result.status === "failed") {
      log(`${id}: the gate gave no answer (scan failed)`);
      return "noAnswer";
    }
    if (!gateStopped) return "accepted";
    return kind.calledBy && result.summary?.includes(TEXT.scan.wrongDocument(kind.calledBy)) ? "named" : "stopped";
  } catch (error) {
    log(`${id}: the gate gave no answer (${errorCode(error)})`);
    return "noAnswer";
  }
}

function row(kind: Kind, happened: Happened[]): string {
  const tally = (...wanted: Happened[]) => happened.filter((one) => wanted.includes(one)).length;
  const cells = [
    kind.title,
    happened.length,
    tally("accepted"),
    tally("stopped", "named"),
    kind.calledBy ? tally("named") : "–",
    tally("noAnswer"),
  ];
  return `| ${cells.join(" | ")} |`;
}

async function run(context: EvalContext): Promise<string> {
  const labels = await loadLabels(context.dir);
  const rows: string[] = [];
  // One at a time, which stays inside Sarvam's rate limits.
  for (const kind of KINDS) {
    const happened: Happened[] = [];
    for (const photo of kind.photos(labels)) {
      const id = photo.replace(/\.\w+$/, "");
      const one = await atGate(id, photo, kind, context);
      const mistake = wrong(kind, one);
      if (mistake) context.log(`Wrong: ${id}: ${mistake}`);
      happened.push(one);
    }
    rows.push(row(kind, happened));
  }
  return [
    "### Gate",
    "",
    "Prescriptions should be accepted and everything else stopped, bills and reports by name.",
    "",
    "| Kind of photo | Photos | Accepted | Stopped | Stopped and named | No answer |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    ...rows,
  ].join("\n");
}

export const gateSection: EvalSection = {
  needs: ["SARVAM_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "BLOB_READ_WRITE_TOKEN"],
  run,
};
