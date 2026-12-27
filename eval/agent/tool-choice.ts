import { SarvamError } from "@/lib/sarvam/calls";
import { askModel, nameOf, type Setup } from "./ask-model";
import { writeRaw } from "./output";
import { parseToolReply } from "./parse";
import { firstMessages } from "./prompt";
import { TOOL_QUESTIONS, type ToolQuestion } from "./questions";
import { judge, toolTable, type ToolRecord } from "./score";

const MODEL_SETUPS: readonly Pick<Setup, "model" | "reasoning">[] = [
  { model: "sarvam-105b", reasoning: "off" },
  { model: "sarvam-105b-conversations", reasoning: "off" },
  { model: "sarvam-105b", reasoning: "low" },
];
const PASSES = 3;
/** The plan allows 60 chat requests a minute. */
const MIN_GAP_MS = 1_100;

type RawRecord = ToolRecord & { id: string; expected: string; reply: unknown };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function ask(setup: Setup, asked: ToolQuestion, pass: number): Promise<RawRecord> {
  const base = { setup: nameOf(setup), language: asked.language, pass, id: asked.id, expected: asked.tool };
  const started = performance.now();
  try {
    const response = await askModel(setup, firstMessages(asked.question, asked.language));
    const ms = performance.now() - started;
    const parsed = parseToolReply(response);
    const { message, finish_reason } = response.choices[0] ?? {};
    return {
      ...base, ms,
      ...judge(parsed, asked),
      calls: message?.tool_calls?.length ?? 0,
      reply: { parsed, finish_reason, content: message?.content, tool_calls: message?.tool_calls, usage: response.usage },
    };
  } catch (error) {
    const { code } = new SarvamError("agent", error);
    return { ...base, ms: performance.now() - started, outcome: "api_error", rightInput: false, calls: 0, reply: { code } };
  }
}

export async function runToolChoice(shared: Pick<Setup, "toolChoice" | "maxTokens">): Promise<string> {
  let records: readonly RawRecord[] = [];
  for (let pass = 1; pass <= PASSES; pass += 1) {
    for (const asked of TOOL_QUESTIONS) {
      // Turn about, so a slow minute at Sarvam falls on every model.
      for (const setup of MODEL_SETUPS) {
        const [record] = await Promise.all([ask({ ...setup, ...shared }, asked, pass), wait(MIN_GAP_MS)]);
        records = [...records, record];
      }
    }
    await writeRaw(`tool-choice-${shared.toolChoice}-${shared.maxTokens}.json`, records);
  }
  const missed = records.filter(({ outcome, rightInput }) => outcome !== "right" || !rightInput);
  return [
    toolTable([...records].sort((a, b) => a.setup.localeCompare(b.setup))),
    "",
    "Not fully right:",
    ...missed.map((record) => {
      const { parsed, code } = record.reply as { parsed?: { tool?: string; input?: unknown }; code?: string };
      const got = code ?? `${parsed?.tool ?? "none"}${record.outcome === "right" ? ` ${JSON.stringify(parsed?.input).slice(0, 120)}` : ""}`;
      return `- ${record.setup} | ${record.language} | pass ${record.pass} | ${record.id} | ${record.outcome} | wanted ${record.expected}, got ${got}`;
    }),
  ].join("\n");
}
