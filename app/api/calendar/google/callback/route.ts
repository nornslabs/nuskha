import {
  encryptGoogleToken,
  exchangeGoogleCode,
  GOOGLE_CALENDAR_COOKIE,
  isGoogleCalendarOAuthConfigured,
} from "@/lib/calendar/google";

function readCookie(request: Request, name: string): string | undefined {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return undefined;
}

export async function GET(request: Request): Promise<Response> {
  if (!isGoogleCalendarOAuthConfigured()) {
    return Response.json({ error: "google_calendar_not_configured" }, { status: 503 });
  }
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const stateRaw = url.searchParams.get("state");
  const expectedNonce = readCookie(request, "nuskha_gcal_state");

  if (!code || !stateRaw || !expectedNonce) {
    return Response.json({ error: "invalid_oauth_callback" }, { status: 400 });
  }

  let returnTo = "/app";
  try {
    const parsed = JSON.parse(Buffer.from(stateRaw, "base64url").toString("utf8")) as {
      nonce?: string;
      returnTo?: string;
    };
    if (parsed.nonce !== expectedNonce) {
      return Response.json({ error: "invalid_oauth_state" }, { status: 400 });
    }
    if (parsed.returnTo && parsed.returnTo.startsWith("/") && !parsed.returnTo.startsWith("//")) {
      returnTo = parsed.returnTo;
    }
  } catch {
    return Response.json({ error: "invalid_oauth_state" }, { status: 400 });
  }

  try {
    const payload = await exchangeGoogleCode({ code, origin: url.origin });
    const sealed = encryptGoogleToken(payload);
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    const headers = new Headers({ Location: `${url.origin}${returnTo}` });
    headers.append(
      "Set-Cookie",
      `${GOOGLE_CALENDAR_COOKIE}=${sealed}; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600${secure}`,
    );
    headers.append("Set-Cookie", "nuskha_gcal_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
    return new Response(null, { status: 302, headers });
  } catch {
    return Response.json({ error: "oauth_exchange_failed" }, { status: 502 });
  }
}
