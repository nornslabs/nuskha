import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { getConsentSummary, CallWorkflowError } from "@/lib/calls/workflow";
import { errorCode } from "@/lib/errors";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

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
    if (error instanceof CallWorkflowError) {
      const status = error.code === "not_ready" || error.code === "no_consent" ? 409 : 503;
      return Response.json({ error: error.code }, { status, headers: { "Cache-Control": "no-store" } });
    }
    console.error(`call status: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
