import { getServices } from "@/lib/services";
import type { ChatRequest, ChatResponse } from "@/lib/services/types";
import { SETTINGS } from "./prompt";

export const MODELS = ["sarvam-105b", "sarvam-105b-conversations"] as const;
export type Reasoning = "off" | "low";
export type Setup = { model: (typeof MODELS)[number]; reasoning: Reasoning };

/** The most one request may take, as in `lib/sarvam/calls.ts`. */
const TIMEOUT_SECONDS = 20;

export const nameOf = ({ model, reasoning }: Setup) => `${model}, reasoning ${reasoning}`;

/** One request, with no retry, so that a failure is seen and not smoothed over. */
export function askModel({ model, reasoning }: Setup, messages: ChatRequest["messages"]): Promise<ChatResponse> {
  // Null turns reasoning off, which the SDK's type leaves out.
  const request = { ...SETTINGS, model, messages, reasoning_effort: reasoning === "off" ? null : reasoning };
  return getServices().sarvam.chat(request as ChatRequest, { timeoutInSeconds: TIMEOUT_SECONDS });
}
