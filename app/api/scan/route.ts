import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { askedSample, isDemoMode, sampleResponse } from "@/lib/demo";
import { scanUploadLimitBytes } from "@/lib/scan/document";
import { createScan, inputErrorStatus } from "@/lib/scan/workflow";
import { ScanInputError } from "@/lib/scan/document";
import { refuseVisitor } from "@/lib/visitor-limit";

const MAX_MULTIPART_OVERHEAD = 64 * 1024;

function errorResponse(error: unknown): Response {
  if (error instanceof ScanInputError) {
    return Response.json({ error: error.code }, { status: inputErrorStatus(error) });
  }
  return Response.json({ error: "unavailable" }, { status: inputErrorStatus(error) });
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
  if (Number.isFinite(length) && length > scanUploadLimitBytes + MAX_MULTIPART_OVERHEAD) {
    return Response.json({ error: "file_too_large" }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "invalid_upload" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "file_required" }, { status: 400 });

  const rawConversationId = form.get("conversation_id") ?? form.get("conversationId");
  const conversationId = typeof rawConversationId === "string" ? rawConversationId.trim() || null : null;
  console.info(`scan: upload conversation_id=${conversationId ?? "missing"}`);
  try {
    const result = await createScan({
      file,
      language: typeof form.get("language") === "string" ? String(form.get("language")) : null,
      person: typeof form.get("person") === "string" ? String(form.get("person")) : null,
      conversationId,
      userId: user.id,
      sessionId: user.sessionId,
    });
    return Response.json(result, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
