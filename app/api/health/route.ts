import { connection } from "next/server";
import { checkHealth } from "@/lib/health";
import { getServices } from "@/lib/services";
import { refuseHealthCheck } from "@/lib/visitor-limit";

export async function GET(request: Request): Promise<Response> {
  // Without this Next may run the check once at build time and serve that.
  await connection();
  const refusal = await refuseHealthCheck(request.headers);
  if (refusal) return refusal;
  const report = await checkHealth(getServices());
  const healthy = Object.values(report).every((status) => status === "ok");
  return Response.json(report, {
    status: healthy ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
