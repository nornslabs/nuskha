import { z } from "zod";
import { processCallWebhook, verifyWebhookSignature } from "@/lib/calls/workflow";

const webhookSchema = z.object({
  attempt_id: z.string().min(1).max(128),
  status: z.enum(["connected", "no_answer", "busy", "failed"]),
  duration: z.number().int().nonnegative().nullable().optional(),
  failure_reason: z.string().nullable().optional(),
  output_agent_variables: z.object({
    took_medicine: z.string().optional(),
    mentions_side_effect: z.union([z.boolean(), z.string()]).optional(),
    missed_medicines: z.string().max(240).optional(),
    family_name: z.string().max(120).optional(),
    family_relation: z.string().max(120).optional(),
    medicine: z.string().max(120).optional(),
  }).optional(),
  final_agent_variables: z.object({
    taken: z.enum(["yes", "not_yet", "stopped", "unknown"]).optional(),
    medicine: z.string().max(120).optional(),
    side_effect: z.union([z.boolean(), z.string()]).optional(),
    wants_callback: z.union([z.boolean(), z.string()]).optional(),
  }).optional(),
  interaction_transcript: z.unknown().optional(),
});

export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const signature = request.headers.get("x-sarvam-signature") ?? request.headers.get("x-webhook-signature");
  const signatureVerified = verifyWebhookSignature(rawBody, signature);
  if (!signatureVerified) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }

  const secret = new URL(request.url).searchParams.get("secret");
  const result = await processCallWebhook(secret, parsed.data, new Date(), { signatureVerified });

  if (result.outcome === "unauthorized") {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (result.outcome === "not_found") {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
