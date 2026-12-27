import "server-only";
import { errorCode } from "@/lib/errors";
import { checkReply, type CheckedAnswer } from "./check";
import { buildContext, type ContextInput } from "./context";
import { lookupTool, type AgentProgress } from "./lookup";
import { runAgent } from "./loop";

/** With it off, the V1 path answers every question. */
export const isAgentEnabled = () => process.env.NUSKHA_AGENT === "1";

/** The agent's answer, checked. Null when it has none in time or the check fails, and V1 should answer instead. */
export async function answerWithAgent(
  input: ContextInput,
  onProgress: (progress: AgentProgress) => void = () => {},
): Promise<CheckedAnswer | null> {
  // Without a saved prescription the medicines are only the phone's word, so none can be looked up (R12.13).
  const lookup = input.scan ? lookupTool(input, onProgress) : null;
  const reply = await runAgent({ messages: buildContext(input), tools: lookup ? [lookup.tool] : [] });
  try {
    return reply && checkReply(reply, { ...input, lookedUp: lookup?.lookedUp() ?? [] });
  } catch (error) {
    console.error(`agent: check failed (${errorCode(error)})`);
    return null;
  }
}
