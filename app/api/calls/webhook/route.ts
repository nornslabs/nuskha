import { z } from "zod";
import { processCallWebhook, verifyWebhookSignature } from "@/lib/calls/workflow";

const webhookSchema = z.object({
  attempt_id: z.string().min(1).max(128),
  status: z.enum(["connected", "no_answer", "busy", "failed"]),
  duration: z.number().nonnegative().nullable().optional(),
  failure_reason: z.string().nullable().optional(),
  output_agent_variables: z.object({
    took_medicine: z.string().nullish(),
    mentions_side_effect: z.union([z.boolean(), z.string()]).nullish(),
    missed_medicines: z.union([z.string().max(240), z.array(z.string().max(120))]).nullish(),
    family_name: z.string().max(120).nullish(),
    family_relation: z.string().max(120).nullish(),
    medicine: z.union([z.string().max(120), z.array(z.string().max(120))]).nullish(),
    family_acknowledged: z.union([z.boolean(), z.string()]).nullish(),
  }).passthrough().nullish(),
  final_agent_variables: z.object({
    taken: z.string().nullish(),
    medicine: z.union([z.string().max(120), z.array(z.string().max(120))]).nullish(),
    side_effect: z.union([z.boolean(), z.string()]).nullish(),
    wants_callback: z.union([z.boolean(), z.string()]).nullish(),
    family_acknowledged: z.union([z.boolean(), z.string()]).nullish(),
  }).passthrough().nullish(),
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
    const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "root"}:${i.code}`).join(",");
    const rawStatus = typeof (body as Record<string, unknown>)?.status === "string" ? (body as Record<string, unknown>).status : "unknown";
    console.warn(`calling: webhook invalid_payload issues=${issues} status=${rawStatus}`);
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }

  const secret = new URL(request.url).searchParams.get("secret");
  const result = await processCallWebhook(secret, parsed.data, new Date(), { signatureVerified });
  const outKeys = Object.keys(parsed.data.output_agent_variables ?? {}).join(",") || "none";
  const finalKeys = Object.keys(parsed.data.final_agent_variables ?? {}).join(",") || "none";
  console.info(
    `calling: webhook attempt_id=${parsed.data.attempt_id} status=${parsed.data.status} outcome=${result.outcome} outKeys=${outKeys} finalKeys=${finalKeys}`,
  );

  if (result.outcome === "unauthorized") {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (result.outcome === "not_found") {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
