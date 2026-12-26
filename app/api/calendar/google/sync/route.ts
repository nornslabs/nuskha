import { z } from "zod";
import { secretMatches } from "@/lib/access";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import {
  decryptGoogleToken,
  GOOGLE_CALENDAR_COOKIE,
  isGoogleCalendarOAuthConfigured,
  syncDoseTimelineToGoogleCalendar,
} from "@/lib/calendar/google";
import { buildDoseTimeline } from "@/lib/schedule/timeline";
import { getServices } from "@/lib/services";

const syncSchema = z.strictObject({
  scanId: z.string().min(1),
  timeZone: z.string().max(64).optional(),
});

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
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const oauthConfigured = isGoogleCalendarOAuthConfigured();
  const token = decryptGoogleToken(readCookie(request, GOOGLE_CALENDAR_COOKIE));
  return Response.json(
    { oauthConfigured, connected: Boolean(token) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const token = decryptGoogleToken(readCookie(request, GOOGLE_CALENDAR_COOKIE));
  if (!token) {
    return Response.json({ error: "not_connected" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const parsed = syncSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const secret = request.headers.get("x-prescription-secret");
  const prescription = await getServices().database.findPrescription(parsed.data.scanId);
  if (!prescription || !secret || !secretMatches(secret, prescription.secretHash)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const timeline = buildDoseTimeline(prescription.medicines);
  if (timeline.slots.length === 0) {
    return Response.json({ createdCount: 0, eventLinks: [] });
  }

  try {
    const result = await syncDoseTimelineToGoogleCalendar({
      accessToken: token.accessToken,
      slots: timeline.slots,
      timeZone: parsed.data.timeZone,
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "calendar_sync_failed" }, { status: 502 });
  }
}
