import { connection } from "next/server";
import { checkHealth } from "@/lib/health";
import { getServices } from "@/lib/services";

export async function GET(): Promise<Response> {
  // Without this Next may run the check once at build time and serve that.
  await connection();
  const report = await checkHealth(getServices());
  const healthy = Object.values(report).every((status) => status === "ok");
  return Response.json(report, {
    status: healthy ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
