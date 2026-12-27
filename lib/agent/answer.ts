import "server-only";
import { errorCode } from "@/lib/errors";
import { createActionTools } from "./actions";
import { checkReply, type CheckedAnswer } from "./check";
import { buildContext, type ContextInput } from "./context";
import { createHistoryTools } from "./history";
import { createLookupTools } from "./lookup";
import { createMemoryTools, loadMemoryContext } from "./memory";
import { runAgent } from "./loop";

/** With it off, the V1 path answers every question. */
export const isAgentEnabled = () => process.env.NUSKHA_AGENT === "1";

/** The agent's answer, checked. Null when it has none in time or the check fails, and V1 should answer instead. */
export async function answerWithAgent(input: ContextInput): Promise<CheckedAnswer | null> {
  const memCtx = await loadMemoryContext(input);
  const history = createHistoryTools(input);
  const actions = createActionTools();
  const lookup = createLookupTools(input.medicines);
  const memory = createMemoryTools({ userId: input.userId, person: input.person, ...memCtx });
  const contextInput: ContextInput = { ...input, memory: { facts: memCtx.facts, episodes: memCtx.episodes } };
  const reply = await runAgent({
    messages: buildContext(contextInput),
    tools: [...history.tools, ...actions.tools, ...lookup.tools, ...memory.tools],
  });
  try {
    return reply && checkReply(reply, input, history.state, actions.state, lookup.state, memory.state);
  } catch (error) {
    console.error(`agent: check failed (${errorCode(error)})`);
    return null;
  }
}
