import type { ChatResponse } from "@/lib/services/types";
import { TOOL_INPUTS, type ToolName } from "./tools";

export type ParsedReply =
  | { kind: "called"; tool: ToolName; input: Record<string, unknown>; calls: number }
  | { kind: "malformed"; tool: string; why: "not JSON" | "wrong shape" | "unknown tool" }
  | { kind: "no_call" }
  /** It ran out of tokens, reasoning, before it called anything. */
  | { kind: "cut_off" };

type Message = ChatResponse["choices"][number]["message"];
/** The parts of a reply that are read. Sarvam sends null for what is not there. */
type ModelReply = {
  choices: {
    finish_reason?: string | null;
    message: {
      content?: string | null;
      tool_calls?: Pick<NonNullable<Message["tool_calls"]>[number], "function">[] | null;
    };
  }[];
};

const isTool = (name: string): name is ToolName => Object.hasOwn(TOOL_INPUTS, name);

function parseJson(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return null;
  }
}

/** The first tool call, checked. The agent takes one tool at a time (R12.10). */
export function parseToolReply(response: ModelReply): ParsedReply {
  const calls = response.choices[0]?.message.tool_calls ?? [];
  if (!calls.length) return { kind: response.choices[0]?.finish_reason === "length" ? "cut_off" : "no_call" };
  const { name, arguments: args } = calls[0].function;
  if (!isTool(name)) return { kind: "malformed", tool: name, why: "unknown tool" };
  const json = parseJson(args);
  if (!json) return { kind: "malformed", tool: name, why: "not JSON" };
  const input = TOOL_INPUTS[name].safeParse(json.value);
  if (!input.success) return { kind: "malformed", tool: name, why: "wrong shape" };
  return { kind: "called", tool: name, input: input.data, calls: calls.length };
}
