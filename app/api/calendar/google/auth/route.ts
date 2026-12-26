import { randomBytes } from "node:crypto";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { buildGoogleAuthUrl, isGoogleCalendarOAuthConfigured } from "@/lib/calendar/google";

export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  if (!isGoogleCalendarOAuthConfigured()) {
    return Response.json({ error: "google_calendar_not_configured" }, { status: 503 });
  }
  const reqUrl = new URL(request.url);
  const returnTo = reqUrl.searchParams.get("returnTo") || "/app";
  const safeReturnTo = returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/app";
  const nonce = randomBytes(16).toString("hex");
  const state = Buffer.from(JSON.stringify({ nonce, returnTo: safeReturnTo })).toString("base64url");
  const authUrl = buildGoogleAuthUrl({ origin: reqUrl.origin, state });

  const headers = new Headers({ Location: authUrl });
  headers.append(
    "Set-Cookie",
    `nuskha_gcal_state=${nonce}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`,
  );
  return new Response(null, { status: 302, headers });
}
