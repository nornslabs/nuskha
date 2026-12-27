import { z } from "zod";
import { isAuthorizedPrescription } from "@/lib/access";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { ensurePrescriptionReminders, reminderPeriod } from "@/lib/calls/workflow";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

const TIME_HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

const toggleSchema = z.strictObject({
  enabled: z.boolean(),
  timeOfDay: z.string().regex(TIME_HHMM).optional(),
  timezone: z.string().min(1).max(64).optional(),
});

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

  const reminders =
    prescription.status === "ready"
      ? await ensurePrescriptionReminders(prescription, user.id)
      : await database.getRemindersForScan(id, user.id);

  return Response.json({ reminders }, { headers: { "Cache-Control": "no-store" } });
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
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_reminder" }, { status: 400 });
  }

  if (parsed.data.timeOfDay) {
    await database.upsertReminder({
      userId: user.id,
      scanId: id,
      timeOfDay: parsed.data.timeOfDay,
      timezone: parsed.data.timezone ?? "Asia/Kolkata",
      ...reminderPeriod(prescription),
      enabled: parsed.data.enabled,
    });
    const reminders = await database.getRemindersForScan(id, user.id);
    return Response.json({ reminders }, { headers: { "Cache-Control": "no-store" } });
  }

  const reminders = await database.setRemindersEnabledForScan(id, user.id, parsed.data.enabled);
  return Response.json({ reminders }, { headers: { "Cache-Control": "no-store" } });
}
