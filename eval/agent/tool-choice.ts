import { SarvamError } from "@/lib/sarvam/calls";
import type { ChatResponse } from "@/lib/services/types";
import { askModel, nameOf, type Setup } from "./ask-model";
import { writeRaw } from "./output";
import { parseToolReply, type ParsedReply } from "./parse";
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

/** How much of a wrong input the report shows. */
const MAX_INPUT_CHARACTERS = 120;

type Choice = ChatResponse["choices"][number];
type RawReply =
  | { code: string }
  | {
      parsed: ParsedReply;
      finish_reason?: Choice["finish_reason"];
      content?: Choice["message"]["content"];
      tool_calls?: Choice["message"]["tool_calls"];
      usage?: ChatResponse["usage"];
    };
type RawRecord = ToolRecord & { id: string; expected: string; reply: RawReply };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The model's response, or the code Sarvam failed with. Nothing else may count as an API error. */
async function send(setup: Setup, { question, language }: ToolQuestion): Promise<{ response: ChatResponse } | { code: string }> {
  const messages = firstMessages(question, language);
  try {
    return { response: await askModel(setup, messages) };
  } catch (error) {
    return { code: new SarvamError("agent", error).code };
  }
}

async function ask(setup: Setup, asked: ToolQuestion, pass: number): Promise<RawRecord> {
  const started = performance.now();
  const sent = await send(setup, asked);
  const ms = performance.now() - started;
  const base = { setup: nameOf(setup), language: asked.language, pass, id: asked.id, expected: asked.tool, ms };
  if ("code" in sent) return { ...base, outcome: "api_error", rightInput: false, calls: 0, reply: sent };
  const { response } = sent;
  const parsed = parseToolReply(response);
  const { message, finish_reason } = response.choices[0] ?? {};
  return {
    ...base,
    ...judge(parsed, asked),
    calls: message?.tool_calls?.length ?? 0,
    reply: { parsed, finish_reason, content: message?.content, tool_calls: message?.tool_calls, usage: response.usage },
  };
}

/** What came back: the error, or the tool, with its input when only that was wrong. */
function got({ outcome, reply }: RawRecord): string {
  if ("code" in reply) return reply.code;
  const { parsed } = reply;
  if (parsed.kind === "called" && outcome === "right") {
    return `${parsed.tool} ${JSON.stringify(parsed.input).slice(0, MAX_INPUT_CHARACTERS)}`;
  }
  return "tool" in parsed ? parsed.tool : "none";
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
    ...missed.map(
      (record) =>
        `- ${record.setup} | ${record.language} | pass ${record.pass} | ${record.id} | ${record.outcome} | wanted ${record.expected}, got ${got(record)}`,
    ),
  ].join("\n");
}
