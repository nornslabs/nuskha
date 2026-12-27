import { connection } from "next/server";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/demo";

/** Whether the app offers the ready-made results. */
export async function GET(request?: Request): Promise<Response> {
  // Without this Next may read the setting once at build time and serve that.
  await connection();
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  return Response.json({ demo: isDemoMode() }, { headers: { "Cache-Control": "private, max-age=60" } });
}
