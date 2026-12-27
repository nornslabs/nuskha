// The agent's loop and its limits. Null means it has no answer, and the V1 path gives one.
import "server-only";
import { z } from "zod";
import { errorCode } from "@/lib/errors";
import { agentStep } from "@/lib/sarvam/calls";
import type { ChatRequest, ChatResponse } from "@/lib/services/types";
import { definitionOf, REPLY, type AgentReply, type AgentTool } from "./tools";

/** The reply is one of them, so that the model can always be made to finish. */
const MAX_TOOL_CALLS = 4;
/** One budget for the whole run: the context, every model call and its retries, and the tools. */
export const AGENT_BUDGET_MS = 12_000;
const MAX_MISTAKES = 1;

type Messages = ChatRequest["messages"];
type ToolCall = NonNullable<ChatResponse["choices"][number]["message"]["tool_calls"]>[number];
type Outcome = { reply: AgentReply } | { failed: string };

/** What the model did wrong, in words for the model. Never logged: they may hold its input. */
type Mistake = { mistake: string };
type Step = { reply: AgentReply } | { tool: AgentTool; input: never } | Mistake;

function parseJson(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return null;
  }
}

function read(call: ToolCall, tools: AgentTool[]): Step {
  const { name, arguments: written } = call.function;
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool && name !== REPLY.name) return { mistake: "There is no such tool." };
  const json = parseJson(written);
  if (!json) return { mistake: "The input is not valid JSON." };
  const input = (tool ?? REPLY).input.safeParse(json.value);
  if (!input.success) return { mistake: `The input does not fit the tool. ${z.prettifyError(input.error)}` };
  return tool ? { tool, input: input.data as never } : { reply: input.data as AgentReply };
}

/** The call as made. The model's own broken JSON is not sent back to it, since the request would be refused. */
const echoed = (call: ToolCall): ToolCall =>
  parseJson(call.function.arguments) ? call : { ...call, function: { ...call.function, arguments: "{}" } };

const answered = (call: ToolCall, result: unknown): Messages => [
  { role: "assistant", tool_calls: [echoed(call)] },
  { role: "tool", tool_call_id: call.id, content: JSON.stringify(result) },
];

function withoutCall(response: ChatResponse): Messages {
  const said = response.choices[0]?.message.content;
  return [
    ...(said ? [{ role: "assistant" as const, content: said }] : []),
    { role: "user", content: "That did not call a tool, so the person cannot see it. Call the reply tool now." },
  ];
}

async function takeTurns(
  context: Messages | Promise<Messages>,
  tools: AgentTool[],
  deadline: number,
  onCall: (name: string) => void,
): Promise<Outcome> {
  const late = () => Date.now() >= deadline;
  let messages = await context;
  let mistakes = 0;

  for (let calls = 0; calls < MAX_TOOL_CALLS;) {
    if (late()) return { failed: "timeout" };
    // The last call it may make has to be the reply, with what it has by then.
    const offered = calls === MAX_TOOL_CALLS - 1 ? [] : tools;
    const response = await agentStep({ messages, tools: [...offered, REPLY].map(definitionOf) }, deadline);
    if (late()) return { failed: "timeout" };

    // One tool at a time: any other it called at once is left out.
    const call = response.choices[0]?.message.tool_calls?.[0];
    if (call) {
      calls += 1;
      onCall([...tools, REPLY].some(({ name }) => name === call.function.name) ? call.function.name : "unknown");
    }
    const step: Step = call ? read(call, offered) : { mistake: "no call" };
    if ("reply" in step) return step;
    if ("mistake" in step) {
      mistakes += 1;
      if (mistakes > MAX_MISTAKES) return { failed: "bad_reply" };
      messages = [...messages, ...(call ? answered(call, { error: step.mistake }) : withoutCall(response))];
    } else {
      const result = await step.tool.run(step.input);
      messages = [...messages, ...answered(call!, result)];
    }
  }
  return { failed: "too_many_calls" };
}

/**
 * Lets the model use tools until it replies. Its reply is only the right shape:
 * nothing in it has been checked against the paper. Null when it broke a limit or
 * failed. A reply that comes after the time is up is dropped.
 */
export async function runAgent(input: {
  messages: Messages | Promise<Messages>;
  tools?: AgentTool[];
}): Promise<AgentReply | null> {
  const startedAt = Date.now();
  let called: string[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<Outcome>((resolve) => {
    timer = setTimeout(() => resolve({ failed: "timeout" }), AGENT_BUDGET_MS);
  });
  const turns = takeTurns(input.messages, input.tools ?? [], startedAt + AGENT_BUDGET_MS, (name) => {
    called = [...called, name];
  }).catch((error: unknown): Outcome => ({ failed: errorCode(error) }));

  const outcome = await Promise.race([turns, timeUp]);
  clearTimeout(timer);
  // P4: names, counts and times only.
  const how = "reply" in outcome ? "replied" : `failed (${outcome.failed})`;
  console.info(`agent: ${how} tools=${called.join(",") || "none"} calls=${called.length} in ${Date.now() - startedAt}ms`);
  return "reply" in outcome ? outcome.reply : null;
}
