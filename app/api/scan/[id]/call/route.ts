import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { CallWorkflowError, getConsentSummary, placeFamilyCall, placePatientCall, saveConsent } from "@/lib/calls/workflow";
import { errorCode } from "@/lib/errors";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

const consentSchema = z.strictObject({
  patientPhone: z.string().max(32).nullable().optional(),
  patientConsented: z.boolean().optional(),
  familyPhone: z.string().max(32).nullable().optional(),
  familyConsented: z.boolean().optional(),
  dailyTimes: z.array(z.string().max(5)).max(6).optional(),
  timezoneOffsetMinutes: z.number().int().min(-720).max(840).optional(),
});

function errorResponse(error: unknown): Response {
  if (error instanceof CallWorkflowError) {
    const status =
      error.code === "invalid_phone" || error.code === "invalid_time"
        ? 400
        : error.code === "not_ready" || error.code === "no_consent"
          ? 409
          : 503;
    return Response.json({ error: error.code }, { status, headers: { "Cache-Control": "no-store" } });
  }
  console.error(`call: unavailable (${errorCode(error)})`);
  return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;
  try {
    const summary = await getConsentSummary(id, request.headers.get("x-prescription-secret"), user.id);
    return summary
      ? Response.json(summary, { headers: { "Cache-Control": "no-store" } })
      : Response.json({ error: "not_found" }, { status: 404 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const parsed = consentSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "invalid_request" }, { status: 400 });

  try {
    const summary = await saveConsent(id, request.headers.get("x-prescription-secret"), parsed.data, user.id);
    return summary
      ? Response.json(summary, { headers: { "Cache-Control": "no-store" } })
      : Response.json({ error: "not_found" }, { status: 404 });
  } catch (error) {
    return errorResponse(error);
  }
}

const callKindSchema = z.strictObject({
  kind: z.enum(["patient", "family"]).optional(),
});

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;
  let kind: "patient" | "family" = "patient";
  const raw = await request.text().catch(() => "");
  if (raw.trim().length > 0) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    const parsed = callKindSchema.safeParse(parsedJson);
    if (!parsed.success) return Response.json({ error: "invalid_request" }, { status: 400 });
    kind = parsed.data.kind ?? "patient";
  }

  const secret = request.headers.get("x-prescription-secret");
  try {
    const placed = kind === "family"
      ? await placeFamilyCall(id, secret, { userId: user.id })
      : await placePatientCall(id, secret, { userId: user.id });
    return placed
      ? Response.json(placed, { headers: { "Cache-Control": "no-store" } })
      : Response.json({ error: "not_found" }, { status: 404 });
  } catch (error) {
    return errorResponse(error);
  }
}
