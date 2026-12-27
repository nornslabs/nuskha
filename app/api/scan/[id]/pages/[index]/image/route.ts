import { isAuthorizedPrescription } from "@/lib/access";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { isPhotoGone } from "@/lib/retention/limits";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string; index: string }> };

const notFound = () => Response.json({ error: "not_found" }, { status: 404 });

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { id, index } = await context.params;
  const pageIndex = Number.parseInt(index, 10);
  if (!/^\d+$/.test(index) || !Number.isFinite(pageIndex) || pageIndex < 0) return notFound();

  const secret = request.headers.get("x-prescription-secret");

  try {
    const { database, storage } = getServices();
    const prescription = await database.findPrescription(id);
    if (!isAuthorizedPrescription(prescription, secret, user.id)) return notFound();

    const pages = await database.listScanPages(prescription.id);
    const page = pages.find((p) => p.pageIndex === pageIndex);
    if (!page?.imageUrl || isPhotoGone(page)) return notFound();

    const file = await storage.read(page.imageUrl);
    if (!file) return notFound();
    return new Response(file.body, {
      headers: {
        "Content-Type": file.contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(`page image: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
