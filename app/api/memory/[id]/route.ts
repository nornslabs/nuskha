import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { NO_STORE } from "@/lib/no-store";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

/** R12.36: Deletes one fact or episode owned by the authenticated user. */
export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { id } = await context.params;
  try {
    const database = getServices().database;
    const deletedFact = await database.deleteMemoryFact(user.id, id);
    const deletedEpisode = deletedFact ? false : await database.deleteMemoryEpisode(user.id, id);
    if (!deletedFact && !deletedEpisode) {
      return Response.json({ error: "not_found" }, { status: 404, ...NO_STORE });
    }
    return Response.json({ deleted: true }, NO_STORE);
  } catch (error) {
    console.error(`memory DELETE [id]: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, ...NO_STORE });
  }
}
