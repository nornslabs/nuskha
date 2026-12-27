import { answerQuestion } from "@/lib/answer/workflow";
import { detectScriptLanguage } from "@/lib/scan/detect-language";
import { nameOf, type Setup } from "./ask-model";
import { answerWithAgent } from "./loop";
import { writeRaw } from "./output";
import { CURRENT } from "./prescriptions";
import { TIMING_QUESTIONS, TOOL_QUESTIONS } from "./questions";
import { timingTable, type TimingRecord } from "./score";
import { EVAL_USER, takeSteps, type SarvamStep } from "./services";

/** R12.9. */
const LIMIT_MS = 12_000;

type Spoken = { text: string; audio: string | null; how: string };
type RawRecord = TimingRecord & {
  id: string;
  repeat: number;
  how: string;
  text: string;
  inLanguage: boolean;
  steps: readonly SarvamStep[];
};
type Asked = (typeof TIMING_QUESTIONS)[number];

/** V1 refuses the lookup questions in one short sentence, so it is also timed on one it answers. */
const V1_CAN_ANSWER: readonly Asked[] = TOOL_QUESTIONS.filter(({ id }) => id === "when");

async function v1({ question, language }: Asked): Promise<Spoken> {
  const result = await answerQuestion(CURRENT.id, null, question, { answerLanguage: language, userId: EVAL_USER });
  if (!result) throw new Error("V1 did not find the prescription");
  return { text: result.text, audio: result.audio, how: result.kind };
}

async function agent({ question, language }: Asked, setup: Setup): Promise<Spoken> {
  const { text, audio, tools, action } = await answerWithAgent(question, language, setup);
  return { text, audio, how: `${tools.join(" > ")} (${action})` };
}

const spent = (steps: readonly SarvamStep[], operation: string) =>
  steps.filter((step) => step.operation === operation).reduce((sum, { ms }) => sum + ms, 0);

/** From the question's text to the whole spoken answer being back. */
async function time(path: string, asked: Asked, repeat: number, answer: () => Promise<Spoken>): Promise<RawRecord> {
  takeSteps();
  const started = performance.now();
  const spoken = await answer().catch((error: unknown) => ({
    text: "",
    audio: null,
    how: `failed: ${error instanceof Error ? error.message : "unknown"}`,
  }));
  const ms = performance.now() - started;
  const steps = takeSteps();
  return {
    path, language: asked.language, id: asked.id, repeat,
    total: spoken.audio ? ms : null,
    model: spent(steps, "chat"),
    speech: spent(steps, "speak"),
    how: spoken.how,
    text: spoken.text,
    inLanguage: (detectScriptLanguage(spoken.text) ?? "en-IN") === asked.language,
    steps,
  };
}

function pathsTaken(records: readonly RawRecord[]): string[] {
  const label = ({ path, language, id, how, steps }: RawRecord) =>
    `${path} | ${language} | ${id} | ${how} | ${steps.filter(({ operation }) => operation === "chat").length} model calls`;
  return [...new Set(records.map(label))].map(
    (each) => `- ${each} | ${records.filter((record) => label(record) === each).length} runs`,
  );
}

export async function runTiming(setup: Setup, repeats: number): Promise<string> {
  let records: readonly RawRecord[] = [];
  for (let repeat = 1; repeat <= repeats; repeat += 1) {
    for (const asked of TIMING_QUESTIONS) {
      // Turn about, so a slow minute at Sarvam falls on both.
      const first = await time("V1", asked, repeat, () => v1(asked));
      const second = await time(`Agent (${nameOf(setup)})`, asked, repeat, () => agent(asked, setup));
      records = [...records, first, second];
    }
    for (const asked of V1_CAN_ANSWER) {
      records = [...records, await time("V1, a question it answers", asked, repeat, () => v1(asked))];
    }
    await writeRaw(`timing-${setup.model}-${setup.reasoning}-${setup.toolChoice}-${setup.maxTokens}.json`, records);
  }
  const notInLanguage = records.filter(({ inLanguage, total }) => total !== null && !inLanguage).length;
  return [
    timingTable([...records].sort((a, b) => b.path.localeCompare(a.path)), LIMIT_MS),
    "",
    `Answers not in the language asked for: ${notInLanguage}`,
    "",
    "What each run did:",
    ...pathsTaken(records),
  ].join("\n");
}
