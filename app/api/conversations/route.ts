import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { deleteEverything } from "@/lib/retention/delete-everything";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

const deleteAllSchema = z.strictObject({
  /** Whose prescriptions the person asked to delete: a delete sent late may find someone else signed in. */
  account: z.string().min(1),
  /** How long the delete waited on the device. What was added since is not part of it. */
  waitedMs: z.number().nonnegative(),
});

export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const database = getServices().database;
  const [conversations, prescriptions] = await Promise.all([
    database.listConversations(user.id),
    database.listUserPrescriptions(user.id),
  ]);
  return Response.json({ conversations, prescriptions }, NO_STORE);
}

/** "Delete everything": all the signed-in user's prescriptions, on this device or not (R12.46). */
export async function DELETE(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const body = deleteAllSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid_request" }, { status: 400, ...NO_STORE });
  if (body.data.account !== user.id) return Response.json({ error: "different_account" }, { status: 409, ...NO_STORE });

  try {
    const finished = await deleteEverything(user.id, new Date(Date.now() - body.data.waitedMs));
    if (finished) return Response.json({ deleted: true }, NO_STORE);
  } catch (error) {
    console.error(`delete everything: failed (${errorCode(error)})`);
  }
  return Response.json({ error: "not_finished" }, { status: 503, ...NO_STORE });
}
