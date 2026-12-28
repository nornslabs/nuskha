import "server-only";
import type { AskProgress } from "@/lib/answer/progress";
import { errorCode } from "@/lib/errors";
import { lookupCopy } from "@/lib/medicine-info/copy";
import { createActionTools, type ActionState } from "./actions";
import { checkReply, fixed, type CheckedAnswer } from "./check";
import { buildContext, type ContextInput } from "./context";
import { createHistoryTools } from "./history";
import { answerWithLlm, isDirectLlmEnabled } from "./llm-answer";
import { lookupTool } from "./lookup";
import { AGENT_BUDGET_MS, runAgent } from "./loop";
import { createMemoryTools, loadMemoryContext, type MemoryState } from "./memory";
import { asksForInformation, asksForSchedule } from "./questions";
import { answerPriceQuestion } from "./price-estimate";
import { answerTimeOfDay } from "./time-of-day";
import type { AgentReply } from "./tools";

/** With it off, the V1 path answers every question. */
export const isAgentEnabled = () => process.env.NUSKHA_AGENT === "1";

/** "When do I take it?", which the V1 path can still answer after a lookup that was not needed. */
const isOnlyForThePaper = (question: string) => asksForSchedule(question) && !asksForInformation(question);

/** Null when the check itself fails. */
async function check(
  reply: AgentReply,
  asked: Parameters<typeof checkReply>[1],
  history: ReturnType<typeof createHistoryTools>,
  actions: ActionState,
  memory: MemoryState,
): Promise<CheckedAnswer | null> {
  try {
    // Looking medicines up can leave the model no call to compare with.
    const wasCompared = history.state.comparison || (!asked.lookedUp.length && !history.state.olderPrescription);
    if (!wasCompared && reply.parts.some(({ source }) => source === "memory")) await history.complete();
    return checkReply(reply, asked, history.state, actions, memory);
  } catch (error) {
    console.error(`agent: check failed (${errorCode(error)})`);
    return null;
  }
}

/** The agent's answer, checked. Null when it has none in time or the check fails, and V1 should answer instead, unless a lookup was cut short. */
export async function answerWithAgent(
  input: ContextInput,
  onProgress: (progress: AskProgress) => void = () => {},
): Promise<CheckedAnswer | null> {
  if (isDirectLlmEnabled()) return answerWithLlm(input);
  const directSchedule = answerTimeOfDay(input.question, input.medicines, input.language);
  if (directSchedule) return directSchedule;
  const directPrice = await answerPriceQuestion(input.question, input.medicines, input.language);
  if (directPrice) return directPrice;
  let isLookingUp = false;
  let isOver = false;
  const tell = (progress: AskProgress) => {
    if (isOver) return;
    isLookingUp = progress === "looking_up";
    onProgress(progress);
  };
  const memCtx = await loadMemoryContext(input);
  // Without a saved prescription the medicines are only the phone's word, so none can be looked up (R12.13).
  const lookup = input.scan ? lookupTool(input, tell, Date.now() + AGENT_BUDGET_MS) : null;
  const history = createHistoryTools(input);
  const actions = createActionTools();
  const memory = createMemoryTools({ userId: input.userId, person: input.person, ...memCtx });
  const contextInput: ContextInput = { ...input, memory: { facts: memCtx.facts, episodes: memCtx.episodes } };
  const tools = [...(lookup ? [lookup.tool] : []), ...history.tools, ...actions.tools, ...memory.tools];
  const reply = await runAgent({ messages: buildContext(contextInput), tools });
  const lookedUp = lookup?.lookedUp() ?? [];
  const isCutOff = isLookingUp || lookedUp.some(({ status }) => status === "unavailable");
  // The agent may run out of time while it looks: V1 answers then, and looks nothing up.
  if (isLookingUp) tell("checking");
  isOver = true;
  const fallbackReply: AgentReply | null =
    !reply && lookedUp.some(({ status }) => status === "found")
      ? {
          action: "answer",
          parts: [{ source: "general", text: "", medicineIndexes: lookedUp.map(({ index }) => index) }],
        }
      : null;
  const toCheck = reply ?? fallbackReply;
  const checked = toCheck && (await check(toCheck, { ...input, lookedUp }, history, actions.state, memory.state));
  if (checked || !isCutOff || isOnlyForThePaper(input.question)) return checked;
  // V1 would say that the paper does not say, as if there were nothing to find.
  return fixed("unavailable", lookupCopy(input.language).unavailable);
}
