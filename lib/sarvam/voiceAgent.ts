import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { state } from "@/lib/fakes/state";
import { getServices } from "@/lib/services";

const REQUIRED_VOICE_ENV = [
  "SARVAM_VOICE_AGENTS_API_KEY",
  "SARVAM_ORG_ID",
  "SARVAM_WORKSPACE_ID",
  "SARVAM_VOICE_AGENT_APP_ID",
  "SARVAM_VOICE_AGENT_APP_VERSION",
  "SARVAM_TELEPHONY_CONNECTION_ID",
  "SARVAM_AGENT_PHONE_NUMBER",
] as const;

export function isVoiceAgentConfigured(): boolean {
  if (process.env.NUSKHA_FAKES === "1") return true;
  return REQUIRED_VOICE_ENV.every((name) => Boolean(process.env[name]?.trim()));
}

function resolveAppConfig(kind: "patient" | "family"): { appId: string; appVersion: string } | null {
  if (kind === "family") {
    const familyAppId = process.env.SARVAM_FAMILY_VOICE_AGENT_APP_ID?.trim() ?? "";
    if (!familyAppId) return null;
    return {
      appId: familyAppId,
      appVersion: process.env.SARVAM_FAMILY_VOICE_AGENT_APP_VERSION?.trim() || "1",
    };
  }
  return {
    appId: process.env.SARVAM_VOICE_AGENT_APP_ID?.trim() ?? "",
    appVersion: process.env.SARVAM_VOICE_AGENT_APP_VERSION?.trim() || "1",
  };
}

export type PlaceOutboundCallInput = {
  to: string;
  kind: "patient" | "family";
  scanId: string;
  variables: Record<string, string>;
  languageName?: string;
  retryCount?: number;
};

export type PlaceOutboundCallResult =
  | { disabled: true }
  | { disabled: false; attemptId: string };

export function extractMissingAgentVariables(detail: string): string[] {
  const match = detail.match(/Agent variables\s*'\{([^}]+)\}'\s*not found/i);
  if (!match) return [];
  return match[1]
    .split(",")
    .map((part) => part.trim().replace(/^['"]|['"]$/g, ""))
    .filter(Boolean);
}

/**
 * Places an instant outbound call via Sarvam Voice Agents and records the row in `call_attempts`.
 * Returns `{ disabled: true }` instead of throwing when any voice agent env var is missing.
 */
export async function placeOutboundCall({
  to,
  kind,
  scanId,
  variables,
  languageName = "English",
  retryCount = 0,
}: PlaceOutboundCallInput): Promise<PlaceOutboundCallResult> {
  if (!isVoiceAgentConfigured()) {
    return { disabled: true };
  }

  const webhookSecret = randomBytes(18).toString("base64url");
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const webhookUrl = `${baseUrl}/api/calls/webhook?secret=${encodeURIComponent(webhookSecret)}`;

  let attemptId: string;
  let effectiveVariables = variables;

  const appConfig = resolveAppConfig(kind);
  if (!appConfig) {
    return { disabled: true };
  }
  const { appId, appVersion } = appConfig;

  if (process.env.NUSKHA_FAKES === "1") {
    const failure = state.failures.get("sarvam");
    if (failure) throw failure;
    attemptId = `fake-attempt-${randomUUID().slice(0, 8)}`;
    state.sarvamCalls.push({
      operation: "chat",
      request: {
        kind: "voice_agent_outbound",
        callKind: kind,
        appId,
        appVersion,
        attemptId,
        userPhoneNumber: to,
        languageName,
        agentVariables: effectiveVariables,
        webhookUrl,
      },
    });
  } else {
    const orgId = process.env.SARVAM_ORG_ID!.trim();
    const workspaceId = process.env.SARVAM_WORKSPACE_ID!.trim();
    const apiKey = process.env.SARVAM_VOICE_AGENTS_API_KEY!.trim();
    const connectionId = process.env.SARVAM_TELEPHONY_CONNECTION_ID!.trim();
    const agentPhoneNumber = process.env.SARVAM_AGENT_PHONE_NUMBER!.trim();

    const parsedVersion = /^\d+$/.test(appVersion) ? Number(appVersion) : appVersion;
    const outboundUrl = `https://apps.sarvam.ai/api/outbounds/v1/orgs/${encodeURIComponent(orgId)}/workspaces/${encodeURIComponent(workspaceId)}/outbounds`;
    const sendOutbound = (agentVars: Record<string, string>) =>
      fetch(outboundUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
        },
        body: JSON.stringify({
          app_config: {
            app_id: appId,
            app_version: parsedVersion,
            connection_config: {
              connection_id: connectionId,
              agent_phone_number: agentPhoneNumber,
            },
            agent_variables: agentVars,
            app_overrides: {
              initial_language_name: languageName,
            },
          },
          user_config: {
            user_phone_number: to,
          },
          webhook_config: {
            url: webhookUrl,
            metadata: { scan_id: scanId, kind },
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });

    let response = await sendOutbound(effectiveVariables);

    if (response.status === 422) {
      const detail = await response.text().catch(() => "");
      const missingKeys = extractMissingAgentVariables(detail).filter((key) => key in effectiveVariables);
      if (missingKeys.length > 0) {
        const missingSet = new Set(missingKeys);
        effectiveVariables = Object.fromEntries(
          Object.entries(effectiveVariables).filter(([key]) => !missingSet.has(key)),
        );
        console.warn(
          `sarvam: app=${appId} rejected unknown agent_variables=${missingKeys.join(",")}; retrying without them`,
        );
        response = await sendOutbound(effectiveVariables);
      } else {
        console.error(`sarvam: outbound failed (${response.status}): ${detail}`);
        throw Object.assign(new Error(`sarvam outbound failed (${response.status})`), {
          status: response.status,
        });
      }
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error(`sarvam: outbound failed (${response.status}): ${detail}`);
      throw Object.assign(new Error(`sarvam outbound failed (${response.status})`), {
        status: response.status,
      });
    }
    const data = (await response.json()) as { attempt_id?: string };
    if (!data.attempt_id) {
      throw new Error("sarvam outbound missing attempt_id");
    }
    attemptId = data.attempt_id;
  }

  const prescription = await getServices().database.findPrescription(scanId);
  await getServices().database.saveCallAttempt({
    attemptId,
    prescriptionId: scanId,
    userId: prescription?.userId ?? null,
    kind,
    webhookSecret,
    retryCount,
    status: "placed",
    duration: null,
    transcript: null,
    variables: effectiveVariables,
    taken: null,
    medicine: null,
    sideEffect: false,
    wantsCallback: false,
    familyAcknowledged: false,
    needsWhatsapp: false,
    scheduledFor: null,
    createdAt: new Date().toISOString(),
    processedAt: null,
  });

  return { disabled: false, attemptId };
}
