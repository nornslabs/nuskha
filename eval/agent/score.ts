import type { ParsedReply } from "./parse";
import type { EvalLanguage, ToolQuestion } from "./questions";

export type Outcome = "right" | "wrong" | "malformed" | "no_call" | "cut_off" | "api_error";

export type ToolRecord = {
  /** The model and its reasoning setting. */
  setup: string;
  language: EvalLanguage;
  pass: number;
  outcome: Outcome;
  rightInput: boolean;
  calls: number;
  ms: number;
};

export type TimingRecord = {
  path: string;
  language: EvalLanguage;
  /** Null when no spoken answer came back. */
  total: number | null;
  model: number;
  speech: number;
};

const plain = (value: unknown) => String(value).trim().toLowerCase();

export function judge(
  parsed: ParsedReply,
  expected: Pick<ToolQuestion, "tool" | "input">,
): Pick<ToolRecord, "outcome" | "rightInput"> {
  if (parsed.kind !== "called") return { outcome: parsed.kind, rightInput: false };
  if (parsed.tool !== expected.tool) return { outcome: "wrong", rightInput: false };
  const rightInput = Object.entries(expected.input).every(([key, value]) => plain(parsed.input[key]) === plain(value));
  return { outcome: "right", rightInput };
}

export function summarize(values: readonly number[]): { n: number; median: number; worst: number } | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  return {
    n: sorted.length,
    median: (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2,
    worst: sorted[sorted.length - 1],
  };
}

const seconds = (ms: number | undefined) => (ms === undefined ? "none" : `${(ms / 1_000).toFixed(1)} s`);
const row = (cells: readonly (string | number)[]) => `| ${cells.join(" | ")} |`;

type Group<T> = { name: string; language: string; members: T[] };

/** One group for each name and language, and one with every language. */
function groups<T extends { language: string }>(records: readonly T[], nameOf: (record: T) => string): Group<T>[] {
  return [...new Set(records.map(nameOf))].flatMap((name) => {
    const own = records.filter((record) => nameOf(record) === name);
    const languages = [...new Set(own.map(({ language }) => language))];
    return [
      ...languages.map((language) => ({ name, language, members: own.filter((record) => record.language === language) })),
      { name, language: "all", members: own },
    ];
  });
}

export function toolTable(records: readonly ToolRecord[]): string {
  const rows = groups(records, ({ setup }) => setup).map(({ name, language, members }) => {
    const count = (outcome: Outcome) => members.filter((record) => record.outcome === outcome).length;
    const first = members.filter(({ pass }) => pass === 1);
    const answered = members.filter(({ outcome }) => outcome !== "api_error");
    return row([
      name, language, members.length, count("right"),
      `${first.filter(({ outcome }) => outcome === "right").length}/${first.length}`,
      count("wrong"), count("malformed"), count("no_call"), count("cut_off"), count("api_error"),
      members.filter(({ rightInput }) => rightInput).length,
      members.filter(({ calls }) => calls > 1).length,
      seconds(summarize(answered.map(({ ms }) => ms))?.median),
    ]);
  });
  return [
    "| Model | Language | Asked | Right tool | Right tool, first pass | Wrong tool | Malformed | No call | Cut off | API error | Right input too | More than one call | Median call |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows,
  ].join("\n");
}

/** Failed runs have no time to give, so they are counted beside the figures. */
export function timingTable(records: readonly TimingRecord[], limitMs: number): string {
  const rows = groups(records, ({ path }) => path).map(({ name, language, members }) => {
    const finished = members.flatMap((record) => (record.total === null ? [] : [{ ...record, total: record.total }]));
    const total = summarize(finished.map((record) => record.total));
    return row([
      name, language, finished.length, members.length - finished.length,
      seconds(total?.median), seconds(total?.worst),
      seconds(summarize(finished.map(({ model }) => model))?.median),
      seconds(summarize(finished.map(({ speech }) => speech))?.median),
      finished.filter((record) => record.total > limitMs).length,
    ]);
  });
  return [
    `| Path | Language | Finished | Failed | Median | Worst | Median, model calls | Median, speech | Over ${limitMs / 1_000} s |`,
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows,
  ].join("\n");
}
