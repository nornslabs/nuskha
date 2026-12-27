// Server-side authentication & user_id resolution for every tool route.
// Chat uses the session user; voice agents use X-Tool-Secret + call_attempt_id.
// Never accepts user_id from tool arguments.
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { getSessionUser } from "@/lib/auth/session";
import { findCallAttemptOwner } from "./store";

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
  const toolSecret = request.headers.get("x-tool-secret");
  if (toolSecret) {
    if (!secretMatches(toolSecret, process.env.TOOL_SECRET)) return null;
    const attemptId = typeof body.call_attempt_id === "string" ? body.call_attempt_id.trim() : "";
    if (!attemptId) return null;
    const owner = await findCallAttemptOwner(attemptId);
    if (!owner) return null;
    const channel: ToolContext["channel"] =
      owner.kind === "family" ? "family_call" : owner.kind === "inbound" ? "inbound_call" : "patient_call";
    return { userId: owner.userId, scanId: owner.scanId, channel };
  }

  const user = await getSessionUser(request);
  if (!user) return null;
  const scanId = typeof body.scan_id === "string" && body.scan_id.trim() ? body.scan_id.trim() : null;
  return { userId: user.id, scanId, channel: "chat" };
}
