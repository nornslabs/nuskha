import { SarvamBusyError, SarvamError } from "@/lib/sarvam/calls";
import { explainPrescription } from "@/lib/explain/workflow";
import { errorCode } from "@/lib/errors";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;

  try {
    const result = await explainPrescription(id, request.headers.get("x-prescription-secret"));
    if (!result) return Response.json({ error: "not_found" }, { status: 404 });
    return Response.json(result, {
      status: result.status === "ready" ? 200 : 202,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const status = error instanceof SarvamBusyError
      ? 429
      : error instanceof SarvamError
        ? (error.status === 429 ? 429 : 503)
        : error instanceof Error && error.message === "explanation_not_ready" ? 409 : 503;
    console.error(`explain: unavailable (${errorCode(error)})`);
    return Response.json({ error: status === 409 ? "explanation_not_ready" : "unavailable" }, { status });
  }
}
