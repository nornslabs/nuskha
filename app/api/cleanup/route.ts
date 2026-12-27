import { timingSafeEqual } from "node:crypto";
import { errorCode } from "@/lib/errors";
import { runRetentionCleanup } from "@/lib/retention/workflow";

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request): Promise<Response> {
  if (!isAuthorized(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const result = await runRetentionCleanup();
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(`cleanup: failed (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
