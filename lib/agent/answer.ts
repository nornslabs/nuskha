import "server-only";
import { errorCode } from "@/lib/errors";
import { createActionTools } from "./actions";
import { checkReply, type CheckedAnswer } from "./check";
import { buildContext, type ContextInput } from "./context";
import { createHistoryTools } from "./history";
import { runAgent } from "./loop";

/** With it off, the V1 path answers every question. */
export const isAgentEnabled = () => process.env.NUSKHA_AGENT === "1";

/** The agent's answer, checked. Null when it has none in time or the check fails, and V1 should answer instead. */
export async function answerWithAgent(input: ContextInput): Promise<CheckedAnswer | null> {
  const history = createHistoryTools(input);
  const actions = createActionTools();
  const reply = await runAgent({
    messages: buildContext(input),
    tools: [...history.tools, ...actions.tools],
  });
  try {
    return reply && checkReply(reply, input, history.state, actions.state);
  } catch (error) {
    console.error(`agent: check failed (${errorCode(error)})`);
    return null;
  }
}
