import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { listCareActivityForScan } from "@/lib/tools/store";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;
  const activity = await listCareActivityForScan(id, user.id);
  return Response.json(activity, { headers: { "Cache-Control": "no-store" } });
}
