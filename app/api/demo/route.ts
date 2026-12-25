import { connection } from "next/server";
import { isDemoMode } from "@/lib/demo";

/** Whether the app offers the ready-made results. */
export async function GET(): Promise<Response> {
  // Without this Next may read the setting once at build time and serve that.
  await connection();
  return Response.json({ demo: isDemoMode() }, { headers: { "Cache-Control": "no-store" } });
}
