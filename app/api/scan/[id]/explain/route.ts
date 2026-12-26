import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { languageSchema } from "@/lib/records";
import { runWithSarvamContext } from "@/lib/sarvam/attempt";
import { SarvamBusyError, SarvamError } from "@/lib/sarvam/calls";
import { explainPrescription } from "@/lib/explain/workflow";
import { errorCode } from "@/lib/errors";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

// No body keeps the prescription's language.
const bodySchema = z.strictObject({ language: languageSchema.optional() });

async function parseBody(request: Request) {
  const text = await request.text();
  if (!text) return bodySchema.safeParse({});
  try {
    return bodySchema.safeParse(JSON.parse(text));
  } catch {
    return bodySchema.safeParse(null);
  }
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;

  const body = await parseBody(request);
  if (!body.success) return Response.json({ error: "bad_language" }, { status: 400 });

  try {
    const result = await runWithSarvamContext(
      { route: "/api/scan/[id]/explain", scanId: id },
      () => explainPrescription(id, request.headers.get("x-prescription-secret"), body.data.language, user.id),
    );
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
