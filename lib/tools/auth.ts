// Server-side authentication & user_id resolution for every tool route.
// Chat uses the session user; voice agents use X-Tool-Secret + call_attempt_id.
// Never accepts user_id from tool arguments.
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { getSessionUser } from "@/lib/auth/session";
import { findCallAttemptOwner, findMostRecentActiveCallOwner, findOwnerByScanId } from "./store";

export type ToolContext = {
  userId: string;
  scanId: string | null;
  channel: "chat" | "patient_call" | "family_call" | "inbound_call";
};

function secretMatches(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function resolveToolContext(
  request: Request,
  body: Record<string, unknown>,
): Promise<ToolContext | null> {
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : null;
  const toolSecret = request.headers.get("x-tool-secret") ?? bearerToken;
  if (toolSecret) {
    if (!secretMatches(toolSecret, process.env.TOOL_SECRET)) {
      console.warn(`tools: 401 invalid tool secret (envSet=${Boolean(process.env.TOOL_SECRET)} via=${bearerToken ? "bearer" : "x-tool-secret"})`);
      return null;
    }
    const attemptId =
      typeof body.call_attempt_id === "string" || typeof body.call_attempt_id === "number"
        ? String(body.call_attempt_id).trim()
        : "";
    const scanIdArg = typeof body.scan_id === "string" ? body.scan_id.trim() : "";
    let owner = attemptId ? await findCallAttemptOwner(attemptId) : null;
    if (!owner && scanIdArg) {
      owner = await findOwnerByScanId(scanIdArg);
    }
    if (!owner && !attemptId) {
      console.warn("tools: call_attempt_id empty; resolving most recent active call owner");
      owner = await findMostRecentActiveCallOwner();
    }
    if (!owner) {
      console.warn(
        `tools: 401 call owner not found (hasAttemptId=${Boolean(attemptId)} bodyKeys=${Object.keys(body).join(",") || "none"})`,
      );
      return null;
    }
    const channel: ToolContext["channel"] =
      owner.kind === "family" ? "family_call" : owner.kind === "inbound" ? "inbound_call" : "patient_call";
    return { userId: owner.userId, scanId: owner.scanId, channel };
  }

  const user = await getSessionUser(request);
  if (!user) {
    const headerNames = [...request.headers.keys()].filter((k) => !["cookie", "authorization"].includes(k)).join(",");
    console.warn(`tools: 401 no tool secret (hasAuth=${Boolean(authHeader)} headers=${headerNames} bodyKeys=${Object.keys(body).join(",") || "none"})`);
    return null;
  }
  const scanId = typeof body.scan_id === "string" && body.scan_id.trim() ? body.scan_id.trim() : null;
  return { userId: user.id, scanId, channel: "chat" };
}
