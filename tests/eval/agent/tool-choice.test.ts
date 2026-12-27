import { rm } from "node:fs/promises";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TOOL_QUESTIONS } from "@/eval/agent/questions";
import { withOnlySarvamReal } from "@/eval/agent/services";
import { runToolChoice } from "@/eval/agent/tool-choice";
import { calling, callingBoth, callingRaw, saying, scriptSarvam, setUpEvaluation, type Turn } from "./scripted-sarvam";

const OFF = "sarvam-105b, reasoning off, tools auto, 4096 tokens";
const CONVERSATIONS = "sarvam-105b-conversations, reasoning off, tools auto, 4096 tokens";
const LOW = "sarvam-105b, reasoning low, tools auto, 4096 tokens";

let evaluation: Awaited<ReturnType<typeof setUpEvaluation>>;
beforeEach(async () => {
  evaluation = await setUpEvaluation();
});
afterEach(async () => {
  vi.useRealTimers();
  await rm(evaluation.dir, { recursive: true, force: true });
});

const run = () => withOnlySarvamReal(() => runToolChoice({ toolChoice: "auto", maxTokens: 4_096 }));

function askedIn({ language, question }: Turn) {
  const asked = TOOL_QUESTIONS.find((each) => each.language === language && each.question === question);
  if (!asked) throw new Error(`not a committed question: ${question}`);
  return asked;
}

function rightCall(turn: Turn) {
  const { tool, input } = askedIn(turn);
  return calling(tool, tool === "reply" ? { parts: [], ...input } : input);
}

const apiError = (): never => {
  throw new Error("Sarvam is down");
};

test("counts each kind of outcome for each model and language", async () => {
  let purposeAsked = 0;
  /** What `sarvam-105b` without reasoning does with the English questions. */
  const mistakes: Record<string, (turn: Turn) => unknown> = {
    // Wrong on the first pass only.
    purpose: (turn) => (++purposeAsked === 1 ? calling("reply", { action: "answer", parts: [] }) : rightCall(turn)),
    "side-effects": () => calling("lookup_medicine", { medicine: " metformin " }),
    milk: () => calling("lookup_medicine", { medicine: "Milk" }),
    when: apiError,
    stop: () => callingRaw("reply", '{"action":'),
    weather: () => calling("toString", {}),
    "same-as-last": () => saying("Two medicines changed."),
    "older-paper": () => saying(null, "length"),
    reminder: () => calling("offer_action", { action: "call_family" }),
    family: () => callingBoth(["offer_action", { action: "send_to_family" }], ["reply", {}]),
  };
  const { startedAt } = scriptSarvam((turn) => {
    if (turn.model === "sarvam-105b-conversations" && turn.language === "hi-IN") return apiError();
    const isMistaken = turn.model === "sarvam-105b" && turn.reasoning === null && turn.language === "en-IN";
    return isMistaken ? mistakes[askedIn(turn).id](turn) : rightCall(turn);
  });

  const report = await run();

  expect(report).toContain(
    "| Model | Language | Asked | Right tool | Right tool, first pass | Wrong tool | Malformed | No call | Cut off | API error | Right input too | More than one call | Median call |",
  );
  expect(report).toContain(`| ${OFF} | en-IN | 30 | 11 | 3/10 | 1 | 9 | 3 | 3 | 3 | 8 | 3 | 0.4 s |`);
  expect(report).toContain(`| ${OFF} | ta-IN | 30 | 30 | 10/10 | 0 | 0 | 0 | 0 | 0 | 30 | 0 | 0.4 s |`);
  expect(report).toContain(`| ${OFF} | all | 90 | 71 | 23/30 | 1 | 9 | 3 | 3 | 3 | 68 | 3 | 0.4 s |`);
  expect(report).toContain(`| ${CONVERSATIONS} | hi-IN | 30 | 0 | 0/10 | 0 | 0 | 0 | 0 | 30 | 0 | 0 | none |`);
  expect(report).toContain(`| ${LOW} | all | 90 | 90 | 30/30 | 0 | 0 | 0 | 0 | 0 | 90 | 0 | 0.4 s |`);

  const missed = (rest: string) => expect(report).toContain(`- ${OFF} | en-IN | pass 1 | ${rest}`);
  missed("purpose | wrong | wanted lookup_medicine, got reply");
  missed('milk | right | wanted lookup_medicine, got lookup_medicine {"medicine":"Milk"}');
  missed("when | api_error | wanted reply, got Error");
  missed("stop | malformed | wanted reply, got reply");
  missed("weather | malformed | wanted reply, got toString");
  missed("same-as-last | no_call | wanted compare_prescriptions, got none");
  expect(report).not.toContain(`${OFF} | en-IN | pass 1 | side-effects |`);

  const gaps = startedAt.slice(1).map((at, index) => at - startedAt[index]);
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1_000);

  const raw = await evaluation.readRaw("tool-choice-auto-4096.json");
  expect(raw).toHaveLength(270);
  const rawFor = (id: string) => raw.find((record) => (record as { id: string }).id === id);
  expect(rawFor("stop")).toMatchObject({ reply: { parsed: { kind: "malformed", why: "not JSON" } } });
  expect(rawFor("weather")).toMatchObject({ reply: { parsed: { kind: "malformed", why: "unknown tool" } } });
  expect(rawFor("reminder")).toMatchObject({ reply: { parsed: { kind: "malformed", why: "wrong shape" } } });
  expect(rawFor("when")).toMatchObject({ outcome: "api_error", reply: { code: "Error" } });
});

test("stops on a reply it cannot handle, and does not call it an API error", async () => {
  scriptSarvam(() => ({}));

  await expect(run()).rejects.toThrow(TypeError);
});
