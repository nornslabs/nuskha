import { getServices } from "@/lib/services";
import type { ChatRequest, ChatResponse } from "@/lib/services/types";
import { SETTINGS } from "./prompt";

export const MODELS = ["sarvam-105b", "sarvam-105b-conversations"] as const;
export type Reasoning = "off" | "low";
/** "required": it must call a tool. "auto": it may answer in plain text instead. */
export type ToolChoice = "required" | "auto";
export type Setup = { model: (typeof MODELS)[number]; reasoning: Reasoning; toolChoice: ToolChoice; maxTokens: number };

/** The most one request may take, as in `lib/sarvam/calls.ts`. */
const TIMEOUT_SECONDS = 20;

export const nameOf = ({ model, reasoning, toolChoice, maxTokens }: Setup) =>
  `${model}, reasoning ${reasoning}, tools ${toolChoice}, ${maxTokens} tokens`;

/** One request, with no retry, so that a failure is seen and not smoothed over. */
export function askModel(
  { model, reasoning, toolChoice, maxTokens }: Setup,
  messages: ChatRequest["messages"],
): Promise<ChatResponse> {
  // Null turns reasoning off, which the SDK's type leaves out.
  const request = {
    ...SETTINGS,
    model,
    messages,
    tool_choice: toolChoice,
    max_tokens: maxTokens,
    reasoning_effort: reasoning === "off" ? null : reasoning,
  };
  return getServices().sarvam.chat(request as ChatRequest, { timeoutInSeconds: TIMEOUT_SECONDS });
}
