import { secretMatches } from "@/lib/access";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string; name: string }> };

// One file name, not a path: it cannot reach outside the prescription's folder.
const FILE_NAME = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9]+)+$/;

// The same answer whatever is wrong, so ids cannot be probed.
const notFound = () => Response.json({ error: "not_found" }, { status: 404 });

/** R1.5: files are private, and reach the patient's device only through here. */
export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { id, name } = await context.params;
  const secret = request.headers.get("x-prescription-secret");
  if (!secret || !FILE_NAME.test(name)) return notFound();

  try {
    const { database, storage } = getServices();
    const prescription = await database.findPrescription(id);
    if (!prescription || !secretMatches(secret, prescription.secretHash)) return notFound();

    const file = await storage.read(`prescriptions/${prescription.id}/${name}`);
    if (!file) return notFound();
    return new Response(file.body, {
      headers: {
        "Content-Type": file.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(`files: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
