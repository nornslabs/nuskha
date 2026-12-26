import { z } from "zod";
import { isAuthorizedPrescription } from "@/lib/access";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { buildDoseTimeline } from "@/lib/schedule/timeline";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

const TIME_HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

const reminderSchema = z.strictObject({
  timeOfDay: z.string().regex(TIME_HHMM, "time_of_day must be HH:MM"),
  timezone: z.string().min(1).max(64).default("Asia/Kolkata"),
  enabled: z.boolean().default(true),
});

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { id } = await context.params;
  const database = getServices().database;
  const prescription = await database.findPrescription(id);
  if (!isAuthorizedPrescription(prescription, request.headers.get("x-prescription-secret"), user.id)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  let reminder = await database.getReminderForScan(id, user.id);
  if (!reminder && prescription.status === "ready") {
    const derivedTime = buildDoseTimeline(prescription.medicines).dailyTimes[0];
    if (derivedTime && TIME_HHMM.test(derivedTime)) {
      reminder = await database.upsertReminder({
        userId: user.id,
        scanId: id,
        timeOfDay: derivedTime,
        timezone: "Asia/Kolkata",
        enabled: true,
      });
    }
  }
  return Response.json({ reminder }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { id } = await context.params;
  const database = getServices().database;
  const prescription = await database.findPrescription(id);
  if (!isAuthorizedPrescription(prescription, request.headers.get("x-prescription-secret"), user.id)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const parsed = reminderSchema.safeParse(body);
  if (!parsed.success || !isValidTimeZone(parsed.data.timezone)) {
    return Response.json({ error: "invalid_reminder" }, { status: 400 });
  }

  const reminder = await database.upsertReminder({
    userId: user.id,
    scanId: id,
    timeOfDay: parsed.data.timeOfDay,
    timezone: parsed.data.timezone,
    enabled: parsed.data.enabled,
  });
  return Response.json({ reminder }, { headers: { "Cache-Control": "no-store" } });
}
