import { z } from "zod";
import { askCopy } from "@/lib/answer/copy";
import { ASK_STREAM_TYPE, respondWithProgress, type AskProgress } from "@/lib/answer/progress";
import { answerQuestion, AskWorkflowError, transcribeQuestion } from "@/lib/answer/workflow";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { languageSchema, medicineSchema } from "@/lib/records";
import { runWithSarvamContext } from "@/lib/sarvam/attempt";
import { SarvamBusyError, SarvamError } from "@/lib/sarvam/calls";
import type { UploadFile } from "@/lib/services/types";
import { refuseVisitor } from "@/lib/visitor-limit";

const textRequestSchema = z.strictObject({
  id: z.string().min(1).max(128),
  question: z.string().trim().min(1).max(1_000),
  answerLanguage: languageSchema.optional(),
  language: languageSchema.optional(),
  medicines: z.array(medicineSchema).max(25).optional(),
}).refine(
  (data) => (data.language === undefined) === (data.medicines === undefined),
  { message: "language and medicines must both be supplied together" },
);

function statusFor(error: unknown): number {
  if (error instanceof AskWorkflowError) {
    if (error.code === "not_ready") return 409;
    if (error.code === "audio_too_large") return 413;
    return 400;
  }
  if (error instanceof SarvamBusyError) return 429;
  if (error instanceof SarvamError) return error.status === 429 ? 429 : 503;
  return 503;
}

function errorResponse(error: unknown): Response {
  const status = statusFor(error);
  const code = error instanceof AskWorkflowError ? error.code : "unavailable";
  if (status === 503) console.error(`ask: unavailable (${errorCode(error)})`);
  return Response.json({ error: code }, { status, headers: { "Cache-Control": "no-store" } });
}

async function transcribe(request: Request, userId: string): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "invalid_audio" }, { status: 400 });
  }
  const id = z.string().min(1).max(128).safeParse(form.get("id"));
  const candidate = form.get("audio");
  if (!id.success || !candidate || typeof candidate === "string" || typeof candidate.arrayBuffer !== "function") {
    return Response.json({ error: "invalid_audio" }, { status: 400 });
  }

  if (candidate.size > 10 * 1024 * 1024) {
    return Response.json({ error: "audio_too_large" }, { status: 413 });
  }
  const baseType = candidate.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!baseType.startsWith("audio/")) {
    return Response.json({ error: "invalid_audio" }, { status: 400 });
  }
  const ext = baseType.includes("mp4") || baseType.includes("m4a")
    ? "m4a"
    : baseType.includes("ogg")
      ? "ogg"
      : baseType.includes("wav")
        ? "wav"
        : "webm";

  try {
    const file: UploadFile = {
      data: new Uint8Array(await candidate.arrayBuffer()),
      filename: `question-audio.${ext}`,
      contentType: baseType || "application/octet-stream",
    };
    const result = await transcribeQuestion(id.data, request.headers.get("x-prescription-secret"), file, undefined, userId);
    if (!result) return Response.json({ error: "not_found" }, { status: 404 });
    if (!result.transcript) {
      return Response.json(
        { error: "not_heard", message: askCopy(result.language).notHeard },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    }
    // The recording is discarded after this response; the patient may correct the transcript before sending it.
    return Response.json(
      { transcript: result.transcript, detectedLanguage: result.detectedLanguage },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

type TypedQuestion = z.infer<typeof textRequestSchema>;

async function answerTyped(
  request: Request,
  { id, question, language, medicines, answerLanguage }: TypedQuestion,
  userId: string,
  onProgress?: (progress: AskProgress) => void,
): Promise<Response> {
  try {
    const fallback = language && medicines ? { language, medicines } : undefined;
    const secret = request.headers.get("x-prescription-secret");
    const result = await runWithSarvamContext(
      { route: "/api/ask", scanId: id },
      () => answerQuestion(id, secret, question, { fallback, answerLanguage, userId, onProgress }),
    );
    return result
      ? Response.json(result, { headers: { "Cache-Control": "no-store" } })
      : Response.json({ error: "not_found" }, { status: 404 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "ask");
  if (refusal) return refusal;
  if (request.headers.get("content-type")?.includes("multipart/form-data")) return transcribe(request, user.id);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_question" }, { status: 400 });
  }
  const parsed = textRequestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "invalid_question" }, { status: 400 });

  const answering = (onProgress?: (progress: AskProgress) => void) => answerTyped(request, parsed.data, user.id, onProgress);
  return request.headers.get("accept")?.includes(ASK_STREAM_TYPE) ? respondWithProgress(answering) : answering();
}
