import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { vi } from "vitest";
import { fakes } from "@/lib/fakes";
import { realServices } from "@/lib/services/real";
import type { ChatRequest, ChatResponse } from "@/lib/services/types";

const CHAT_MS = 400;
const SPEAK_MS = 500;
const CALL_ID = "call-1";

/** One chat request, as the script sees it. */
export type Turn = {
  from: "agent" | "V1";
  model: string;
  reasoning: string | null | undefined;
  language: string;
  question: string;
  /** Whether the result of its call has already been sent back. */
  lookedUp: boolean;
};

const toolCall = (name: string, args: string) => ({ id: CALL_ID, type: "function", function: { name, arguments: args } });
export const callingRaw = (name: string, args: string) => ({ choices: [{ message: { tool_calls: [toolCall(name, args)] } }] });
export const calling = (name: string, input: unknown) => callingRaw(name, JSON.stringify(input));
export const callingBoth = (first: [string, unknown], second: [string, unknown]) => ({
  choices: [{ message: { tool_calls: [first, second].map(([name, input]) => toolCall(name, JSON.stringify(input))) } }],
});
export const saying = (content: string | null, finish_reason = "stop") => ({ choices: [{ finish_reason, message: { content } }] });

function turnOf(request: ChatRequest): Turn {
  const [, user] = request.messages;
  const { question, language } = JSON.parse(String(user.content));
  return {
    from: request.tools ? "agent" : "V1",
    model: String(request.model),
    reasoning: request.reasoning_effort,
    language,
    question,
    lookedUp: request.messages.some((message) => "tool_call_id" in message && message.tool_call_id === CALL_ID),
  };
}

/**
 * Stands in for the real Sarvam, on a clock that jumps from one wait to the next.
 * The script gives each reply, or throws. Returns the requests' start times.
 */
export function scriptSarvam(script: (turn: Turn) => unknown): { startedAt: number[] } {
  const startedAt: number[] = [];
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  vi.spyOn(realServices.sarvam, "chat").mockImplementation(async (request) => {
    startedAt.push(performance.now());
    await wait(CHAT_MS);
    return script(turnOf(request)) as ChatResponse;
  });
  vi.spyOn(realServices.sarvam, "speak").mockImplementation(async () => {
    await wait(SPEAK_MS);
    return { request_id: "speech", audios: ["d2F2"] };
  });
  return { startedAt };
}

/** No network, no real waiting, and raw replies in a folder of the test's own. */
export async function setUpEvaluation(): Promise<{ dir: string; readRaw: (name: string) => Promise<unknown[]> }> {
  const dir = await mkdtemp(join(tmpdir(), "eval-agent-test-"));
  vi.stubEnv("EVAL_OUTPUT_DIR", dir);
  vi.stubEnv("NUSKHA_FAKES", "");
  vi.stubEnv("SARVAM_API_KEY", "not-a-key");
  vi.stubGlobal("fetch", () => {
    throw new Error("a test tried to use the network");
  });
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
  vi.setTimerTickMode("nextTimerAsync");
  fakes.reset();
  return { dir, readRaw: async (name) => JSON.parse(await readFile(join(dir, name), "utf8")) };
}
