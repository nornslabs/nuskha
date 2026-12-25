import { z } from "zod";
import { processCallWebhook } from "@/lib/calls/workflow";

const webhookSchema = z.object({
  attempt_id: z.string().min(1).max(128),
  status: z.enum(["connected", "no_answer", "busy", "failed"]),
  failure_reason: z.string().nullable().optional(),
  final_agent_variables: z.object({
    taken: z.enum(["yes", "not_yet", "stopped", "unknown"]).optional(),
    medicine: z.string().max(120).optional(),
    side_effect: z.union([z.boolean(), z.string()]).optional(),
    wants_callback: z.union([z.boolean(), z.string()]).optional(),
  }).optional(),
  interaction_transcript: z.unknown().optional(),
});

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }

  const secret = new URL(request.url).searchParams.get("secret");
  const result = await processCallWebhook(secret, parsed.data);

  if (result.outcome === "unauthorized") {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (result.outcome === "not_found") {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
