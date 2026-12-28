import { z } from "zod";
import { getUserPhoneStatus, InvalidPhoneError, saveUserPhones } from "@/lib/auth/phones";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { refuseVisitor } from "@/lib/visitor-limit";

const savePhonesSchema = z.strictObject({
  patientPhone: z.string().trim().max(24).nullable().optional(),
  familyPhone: z.string().trim().max(24).nullable().optional(),
  skip: z.boolean().optional(),
});

export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const status = await getUserPhoneStatus(user.id);
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = savePhonesSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_phones" }, { status: 400 });
  }

  try {
    const status = await saveUserPhones(user.id, parsed.data);
    return Response.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof InvalidPhoneError) {
      return Response.json({ error: error.message, field: error.field }, { status: 400 });
    }
    throw error;
  }
}
