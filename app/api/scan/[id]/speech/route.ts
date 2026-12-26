import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { refuseVisitor } from "@/lib/visitor-limit";
import { runWithSarvamContext } from "@/lib/sarvam/attempt";
import { SarvamBusyError, SarvamError } from "@/lib/sarvam/calls";
import { SpeechRequestError, speakPrescriptionClip } from "@/lib/explain/speech";

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = z.strictObject({
  clip: z.union([
    z.enum(["summary", "safety"]),
    z.strictObject({ kind: z.literal("medicine"), index: z.number().int().nonnegative() }),
  ]),
  pace: z.number().min(0.5).max(2).default(1),
});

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
    return Response.json({ error: "invalid_clip" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "invalid_clip" }, { status: 400 });

  const clip = typeof parsed.data.clip === "string"
    ? { kind: parsed.data.clip }
    : parsed.data.clip;
  try {
    const response = await runWithSarvamContext(
      { route: "/api/scan/[id]/speech", scanId: id },
      () =>
        speakPrescriptionClip({
          id,
          secret: request.headers.get("x-prescription-secret"),
          userId: user.id,
          clip,
          pace: parsed.data.pace,
        }),
    );
    return response ?? Response.json({ error: "not_found" }, { status: 404 });
  } catch (error) {
    const status = error instanceof SarvamBusyError
      ? 429
      : error instanceof SarvamError
        ? (error.status === 429 ? 429 : 503)
        : error instanceof SpeechRequestError && error.code === "explanation_not_ready" ? 409 : 503;
    const code = error instanceof SpeechRequestError ? error.code : "unavailable";
    return Response.json({ error: code }, { status });
  }
}
