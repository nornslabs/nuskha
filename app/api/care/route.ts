import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { listCareOverview } from "@/lib/tools/store";
import { refuseVisitor } from "@/lib/visitor-limit";

export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const overview = await listCareOverview(user.id);
  return Response.json(overview, { headers: { "Cache-Control": "no-store" } });
}
