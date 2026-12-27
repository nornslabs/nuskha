import "server-only";
import type { AskProgress } from "@/lib/answer/progress";
import { errorCode } from "@/lib/errors";
import { checkReply, type CheckedAnswer } from "./check";
import { buildContext, type ContextInput } from "./context";
import { createHistoryTools } from "./history";
import { lookupTool } from "./lookup";
import { runAgent } from "./loop";

/** With it off, the V1 path answers every question. */
export const isAgentEnabled = () => process.env.NUSKHA_AGENT === "1";

/** The agent's answer, checked. Null when it has none in time or the check fails, and V1 should answer instead. */
export async function answerWithAgent(
  input: ContextInput,
  onProgress: (progress: AskProgress) => void = () => {},
): Promise<CheckedAnswer | null> {
  let isLookingUp = false;
  let isOver = false;
  const tell = (progress: AskProgress) => {
    if (isOver) return;
    isLookingUp = progress === "looking_up";
    onProgress(progress);
  };
  // Without a saved prescription the medicines are only the phone's word, so none can be looked up (R12.13).
  const lookup = input.scan ? lookupTool(input, tell) : null;
  const history = createHistoryTools(input);
  const tools = [...(lookup ? [lookup.tool] : []), ...history.tools];
  const reply = await runAgent({ messages: buildContext(input), tools });
  // The agent may run out of time while it looks: V1 answers then, and looks nothing up.
  if (isLookingUp) tell("checking");
  isOver = true;
  try {
    return reply && checkReply(reply, { ...input, lookedUp: lookup?.lookedUp() ?? [] }, history.state);
  } catch (error) {
    console.error(`agent: check failed (${errorCode(error)})`);
    return null;
  }
}
