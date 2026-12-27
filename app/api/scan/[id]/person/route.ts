import { z } from "zod";
import { differentAccountResponse, getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { NO_STORE } from "@/lib/no-store";
import { personLabelSchema } from "@/lib/records";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = z.strictObject({
  /** Whose choice it is: one sent late may find someone else signed in. */
  account: z.string().min(1),
  person: personLabelSchema,
  /** How long ago it was chosen, as the phone's clock may be wrong. A newer choice is kept. */
  waitedMs: z.number().nonnegative(),
});

/** Saves who a prescription is for (R12.45). The name is sent in the body, so that no address holds it. */
export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid_request" }, { status: 400, ...NO_STORE });

  const { account, person, waitedMs } = body.data;
  if (account !== user.id) return differentAccountResponse();

  const { id } = await context.params;
  try {
    const saved = await getServices().database.setPerson(id, user.id, person, new Date(Date.now() - waitedMs));
    if (saved === "missing") return Response.json({ error: "not_found" }, { status: 404, ...NO_STORE });
    return Response.json({ saved: saved === "saved" }, NO_STORE);
  } catch (error) {
    console.error(`person label: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, ...NO_STORE });
  }
}
