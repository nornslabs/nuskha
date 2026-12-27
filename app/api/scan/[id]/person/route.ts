import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { personLabelSchema } from "@/lib/records";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = z.strictObject({ person: personLabelSchema });
const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/** Saves who a prescription is for (R12.45). The name is sent in the body, so that no address holds it. */
export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid_person" }, { status: 400, ...NO_STORE });

  const { id } = await context.params;
  try {
    const saved = await getServices().database.setPerson(id, user.id, body.data.person);
    if (!saved) return Response.json({ error: "not_found" }, { status: 404, ...NO_STORE });
    return Response.json({ saved: true }, NO_STORE);
  } catch (error) {
    console.error(`person label: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, ...NO_STORE });
  }
}
