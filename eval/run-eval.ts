import { readFile } from "node:fs/promises";
import path from "node:path";
import { gateDecision } from "@/lib/scan/gate";
import { medicinesFromExtraction } from "@/lib/scan/medicine";

export type FieldAccuracyRow = {
  field: "name" | "strength" | "frequency" | "foodTiming" | "days";
  correct: number;
  total: number;
  accuracy: string;
};

export type GateAccuracyMetrics = {
  total: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: string;
  recall: string;
  accuracy: string;
};

export type EvalReport = {
  prescriptionCount: number;
  fields: FieldAccuracyRow[];
  gate: GateAccuracyMetrics;
  markdown: string;
};

function parseCsv(raw: string): Record<string, string>[] {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    return Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
  });
}

function pct(num: number, den: number): string {
  if (den === 0) return "0.0%";
  return `${((num / den) * 100).toFixed(1)}%`;
}

function norm(value: string | number | null | undefined): string {
  return String(value ?? "").trim().toLowerCase();
}

export async function runEval(evalDir = path.resolve(process.cwd(), "eval")): Promise<EvalReport> {
  const [gtRaw, gateRaw] = await Promise.all([
    readFile(path.join(evalDir, "ground-truth.csv"), "utf8"),
    readFile(path.join(evalDir, "gate-cases.csv"), "utf8"),
  ]);

  const gtRows = parseCsv(gtRaw);
  const gateRows = parseCsv(gateRaw);

  const counts: Record<FieldAccuracyRow["field"], { correct: number; total: number }> = {
    name: { correct: 0, total: 0 },
    strength: { correct: 0, total: 0 },
    frequency: { correct: 0, total: 0 },
    foodTiming: { correct: 0, total: 0 },
    days: { correct: 0, total: 0 },
  };

  for (const row of gtRows) {
    const conf = Number(row.confidence || "0.95");
    const [extracted] = medicinesFromExtraction({
      result: {
        medicines: [
          {
            name: row.name || null,
            strength: row.strength || null,
            frequency: row.frequency || null,
            food_timing: row.food_timing || null,
            days: row.days ? `${row.days} days` : null,
            original_line: row.original_line || null,
          },
        ],
      },
      annotations: {
        medicines: [
          {
            name: { confidence: conf },
            strength: { confidence: conf },
            frequency: { confidence: conf },
            food_timing: { confidence: conf },
            days: { confidence: conf },
            original_line: { confidence: conf },
          },
        ],
      },
    });

    if (!extracted) continue;
    counts.name.total += 1;
    if (norm(extracted.name.value) === norm(row.name)) counts.name.correct += 1;

    counts.strength.total += 1;
    if (norm(extracted.strength.value) === norm(row.strength)) counts.strength.correct += 1;

    counts.frequency.total += 1;
    if (norm(extracted.frequency.value) === norm(row.frequency)) counts.frequency.correct += 1;

    counts.foodTiming.total += 1;
    if (norm(extracted.foodTiming.value) === norm(row.food_timing)) counts.foodTiming.correct += 1;

    counts.days.total += 1;
    const expectedDays = row.days ? String(Number(row.days)) : "";
    const gotDays = extracted.days.value !== null ? String(extracted.days.value) : "";
    if (gotDays === expectedDays) counts.days.correct += 1;
  }

  const fields: FieldAccuracyRow[] = (Object.keys(counts) as FieldAccuracyRow["field"][]).map((field) => ({
    field,
    correct: counts[field].correct,
    total: counts[field].total,
    accuracy: pct(counts[field].correct, counts[field].total),
  }));

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (const row of gateRows) {
    const expected = row.expected_accept === "true";
    const decision = gateDecision({
      result: {
        type: row.category,
        classification_status: row.classification_status,
        confidence: Number(row.confidence || "0.9"),
      },
    });
    if (decision.accepted && expected) tp += 1;
    else if (decision.accepted && !expected) fp += 1;
    else if (!decision.accepted && !expected) tn += 1;
    else fn += 1;
  }

  const gate: GateAccuracyMetrics = {
    total: gateRows.length,
    tp,
    fp,
    tn,
    fn,
    precision: pct(tp, tp + fp),
    recall: pct(tp, tp + fn),
    accuracy: pct(tp + tn, gateRows.length),
  };

  const fieldTable = [
    "| Field | Correct | Total | Accuracy |",
    "| --- | ---: | ---: | ---: |",
    ...fields.map((f) => `| \`${f.field}\` | ${f.correct} | ${f.total} | ${f.accuracy} |`),
  ].join("\n");

  const gateTable = [
    "| Metric | Value |",
    "| --- | ---: |",
    `| Cases | ${gate.total} |`,
    `| Precision | ${gate.precision} |`,
    `| Recall | ${gate.recall} |`,
    `| Overall accuracy | ${gate.accuracy} |`,
  ].join("\n");

  const markdown = `### Field accuracy (${gtRows.length} synthetic de-identified prescriptions)\n\n${fieldTable}\n\n### Gate accuracy (${gate.total} cases)\n\n${gateTable}`;

  return {
    prescriptionCount: gtRows.length,
    fields,
    gate,
    markdown,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void runEval().then((report) => {
    console.log(report.markdown);
  });
}
