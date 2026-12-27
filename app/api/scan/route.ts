import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { askedSample, isDemoMode, sampleResponse } from "@/lib/demo";
import { errorCode } from "@/lib/errors";
import { scanUploadLimitBytes, ScanInputError } from "@/lib/scan/document";
import { createScan, inputErrorStatus, ScanRequestError } from "@/lib/scan/workflow";
import { TEXT } from "@/lib/text";
import { refuseVisitor } from "@/lib/visitor-limit";

const MAX_MULTIPART_OVERHEAD = 64 * 1024;
const MAX_PAGES = 5;

function errorResponse(error: unknown): Response {
  if (error instanceof ScanInputError) {
    return Response.json({ error: error.code }, { status: inputErrorStatus(error) });
  }
  if (error instanceof ScanRequestError) {
    if (error.code === "too_many_pages") {
      return Response.json({ error: error.code, message: TEXT.scan.tooManyPages }, { status: 400 });
    }
    return Response.json({ error: error.code }, { status: 400 });
  }
  console.error(`scan: create failed (${errorCode(error)}): ${error instanceof Error ? error.message : String(error)}`);
  return Response.json({ error: "unavailable" }, { status: inputErrorStatus(error) });
}

function collectFiles(form: FormData): { files?: File[]; file?: File } {
  const multi = [...form.getAll("images[]"), ...form.getAll("images")].filter(
    (entry): entry is File => entry instanceof File,
  );
  if (multi.length > 0) return { files: multi };
  const single = form.get("file");
  if (single instanceof File) return { file: single };
  return {};
}

export async function POST(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const refusal = await refuseVisitor(request, "scan");
  if (refusal) return refusal;

  const sample = await askedSample(request);
  if (sample) {
    return isDemoMode() ? sampleResponse(sample) : Response.json({ error: "not_found" }, { status: 404 });
  }

  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_PAGES * scanUploadLimitBytes + MAX_MULTIPART_OVERHEAD) {
    return Response.json({ error: "file_too_large" }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "invalid_upload" }, { status: 400 });
  }

  const { files, file } = collectFiles(form);
  if (!files && !file) return Response.json({ error: "file_required" }, { status: 400 });
  if (files && files.length > MAX_PAGES) {
    return Response.json({ error: "too_many_pages", message: TEXT.scan.tooManyPages }, { status: 400 });
  }

  const rawConversationId = form.get("conversation_id") ?? form.get("conversationId");
  const conversationId = typeof rawConversationId === "string" ? rawConversationId.trim() || null : null;
  console.info(`scan: upload conversation_id=${conversationId ?? "missing"}`);
  try {
    const result = await createScan({
      file,
      files,
      language: typeof form.get("language") === "string" ? String(form.get("language")) : null,
      person: typeof form.get("person") === "string" ? String(form.get("person")) : null,
      conversationId,
      userId: user.id,
      sessionId: user.sessionId,
    });
    if (result.duplicate) {
      return Response.json(
        {
          ...result,
          status: result.status === "ready" ? "ready" : "processing",
          conversation_id: result.conversationId ?? null,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }
    return Response.json(
      { ...result, conversation_id: result.conversationId ?? null },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
