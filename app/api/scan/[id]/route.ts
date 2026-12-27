import { z } from "zod";
import { differentAccountResponse, getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { NO_STORE } from "@/lib/no-store";
import { confirmReadAnyway, inputErrorStatus, pollScan, retryTimedOutScan, ScanRequestError } from "@/lib/scan/workflow";
import { deletePrescriptionData } from "@/lib/share/workflow";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };
const actionSchema = z.union([
  z.strictObject({ confirmed: z.literal(true) }),
  z.strictObject({ retry: z.literal(true) }),
]);

/** Whose prescription it was: a delete sent late may find someone else signed in. */
const deleteSchema = z.object({ account: z.string() });

function response(result: Awaited<ReturnType<typeof pollScan>>): Response {
  if (!result) return Response.json({ error: "not_found" }, { status: 404 });
  const terminal = result.status === "ready" || result.status === "rejected" || result.status === "failed";
  return Response.json(result, {
    status: terminal ? 200 : 202,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;
  return response(await pollScan(id, request.headers.get("x-prescription-secret"), user.id));
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_confirmation" }, { status: 400 });
  }
  const action = actionSchema.safeParse(body);
  if (!action.success) {
    return Response.json({ error: "invalid_confirmation" }, { status: 400 });
  }
  try {
    const secret = request.headers.get("x-prescription-secret");
    const result = "confirmed" in action.data
      ? await confirmReadAnyway(id, secret, true, user.id)
      : await retryTimedOutScan(id, secret, user.id);
    if (!result) return Response.json({ error: "not_found" }, { status: 404 });
    return response(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof ScanRequestError ? error.code : "unavailable" },
      { status: inputErrorStatus(error) },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const asked = deleteSchema.safeParse(await request.json().catch(() => null));
  if (asked.success && asked.data.account !== user.id) return differentAccountResponse();

  const { id } = await context.params;
  try {
    const outcome = await deletePrescriptionData(id, request.headers.get("x-prescription-secret"), user.id);
    if (outcome === "missing") return Response.json({ error: "not_found" }, { status: 404 });
    if (outcome === "deleted") return Response.json({ deleted: true }, NO_STORE);
  } catch (error) {
    console.error(`delete: failed id=${id} (${errorCode(error)})`);
  }
  return Response.json({ error: "not_finished" }, { status: 503, ...NO_STORE });
}
