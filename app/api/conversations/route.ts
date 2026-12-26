import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const database = getServices().database;
  const [conversations, prescriptions] = await Promise.all([
    database.listConversations(user.id),
    database.listUserPrescriptions(user.id),
  ]);
  return Response.json({ conversations, prescriptions }, { headers: { "Cache-Control": "no-store" } });
}
