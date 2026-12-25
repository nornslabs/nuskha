import "server-only";
import { randomUUID } from "node:crypto";
import { requireEnv } from "@/lib/env";
import { state } from "@/lib/fakes/state";

export type OutboundCallRequest = {
  userPhoneNumber: string;
  languageName: string;
  agentVariables: Record<string, string>;
  webhookUrl: string;
  metadata?: Record<string, string>;
};

export type OutboundCallResponse = {
  attempt_id: string;
};

/**
 * Places an instant outbound call via Sarvam Voice Agents (Phase 9).
 * Uses `NUSKHA_FAKES=1` in tests to record outbound payloads without network calls.
 */
export async function placeSarvamOutboundCall(request: OutboundCallRequest): Promise<OutboundCallResponse> {
  if (process.env.NUSKHA_FAKES === "1") {
    const attemptId = `fake-attempt-${randomUUID().slice(0, 8)}`;
    state.sarvamCalls.push({
      operation: "chat",
      request: {
        kind: "voice_agent_outbound",
        attemptId,
        ...request,
      },
    });
    const failure = state.failures.get("sarvam");
    if (failure) throw failure;
    return { attempt_id: attemptId };
  }

  const orgId = requireEnv("SARVAM_VOICE_ORG_ID");
  const workspaceId = requireEnv("SARVAM_VOICE_WORKSPACE_ID");
  const apiKey = requireEnv("SARVAM_VOICE_API_KEY");
  const appId = requireEnv("SARVAM_VOICE_APP_ID");
  const appVersion = requireEnv("SARVAM_VOICE_APP_VERSION");
  const connectionId = requireEnv("SARVAM_VOICE_CONNECTION_ID");
  const agentPhoneNumber = requireEnv("SARVAM_VOICE_AGENT_NUMBER");

  const response = await fetch(
    `https://apps.sarvam.ai/api/outbounds/v1/orgs/${encodeURIComponent(orgId)}/workspaces/${encodeURIComponent(workspaceId)}/outbounds`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify({
        app_config: {
          app_id: appId,
          app_version: appVersion,
          connection_config: {
            connection_id: connectionId,
            agent_phone_number: agentPhoneNumber,
          },
          agent_variables: request.agentVariables,
          app_overrides: {
            initial_language_name: request.languageName,
          },
        },
        user_config: {
          user_phone_number: request.userPhoneNumber,
        },
        webhook_config: {
          url: request.webhookUrl,
          metadata: request.metadata ?? {},
        },
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) {
    throw Object.assign(new Error(`sarvam outbound failed (${response.status})`), {
      status: response.status,
    });
  }
  const data = (await response.json()) as { attempt_id?: string };
  if (!data.attempt_id) {
    throw new Error("sarvam outbound missing attempt_id");
  }
  return { attempt_id: data.attempt_id };
}
