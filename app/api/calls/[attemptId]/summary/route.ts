import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { generateCallSummary } from "@/lib/calls/summary";
import { errorCode } from "@/lib/errors";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ attemptId: string }> };

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "ask");
  if (refusal) return refusal;
  const { attemptId } = await context.params;
  try {
    const result = await generateCallSummary(attemptId, user.id);
    if (!result) {
      return Response.json({ error: "not_found" }, { status: 404 });
    }
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(`call-summary: failed (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
