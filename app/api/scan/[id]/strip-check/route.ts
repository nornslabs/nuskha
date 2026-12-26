import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { checkMedicineStrip } from "@/lib/strip-check/workflow";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { id } = await context.params;
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "invalid_photo" }, { status: 400 });
  }

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_PHOTO_BYTES || !ALLOWED_MIME_TYPES.has(file.type)) {
    return Response.json({ error: "invalid_photo" }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await checkMedicineStrip({
      id,
      secret: request.headers.get("x-prescription-secret"),
      userId: user.id,
      photo: {
        data: buffer,
        filename: file.name || "strip.jpg",
        contentType: file.type,
      },
    });
    if (!result) return Response.json({ error: "not_found" }, { status: 404 });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
