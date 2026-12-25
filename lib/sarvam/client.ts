import "server-only";
import { SarvamAIClient } from "sarvamai";
import { requireEnv } from "@/lib/env";

export function createSarvamClient(): SarvamAIClient {
  return new SarvamAIClient({
    apiSubscriptionKey: requireEnv("SARVAM_API_KEY"),
    // The SDK retries the wrong errors for R1.10, so callers retry themselves.
    maxRetries: 0,
  });
}
