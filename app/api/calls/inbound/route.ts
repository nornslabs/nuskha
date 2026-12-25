import { z } from "zod";
import { resolveInboundCall, verifyWebhookSignature } from "@/lib/calls/workflow";

const inboundSchema = z.object({
  scan_id: z.string().min(1).max(128).optional(),
  prescription_secret: z.string().min(1).max(256).optional(),
  caller_phone: z.string().min(4).max(32).optional(),
  patient_name: z.string().min(1).max(120).optional(),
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
  const parsed = inboundSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }

  const result = await resolveInboundCall(
    {
      scanId: parsed.data.scan_id,
      prescriptionSecret: parsed.data.prescription_secret,
      callerPhone: parsed.data.caller_phone,
      patientName: parsed.data.patient_name,
    },
    { signatureVerified },
  );

  if (result.outcome === "unauthorized") {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (result.outcome === "no_consent") {
    return Response.json({ error: "no_consent" }, { status: 403 });
  }
  if (result.outcome !== "ok") {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  return Response.json(
    { found: true, agent_variables: result.agent_variables },
    { headers: { "Cache-Control": "no-store" } },
  );
}
