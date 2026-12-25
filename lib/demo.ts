import "server-only";
import { z } from "zod";
import sample from "@/fixtures/demo-result.json";
import { savedPrescriptionSchema } from "@/lib/records";
import { TEXT } from "@/lib/text";

/** What the app sends to try the built-in sample: nothing of the visitor's own. */
const SAMPLE_REQUEST = z.strictObject({ sample: z.literal(true) });

/**
 * R1.14: true only for a request for the built-in sample. An upload, or a body
 * carrying anything else, is the visitor's own and never gets sample medicines.
 */
export async function asksForSample(request: Request): Promise<boolean> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return false;
  const body: unknown = await request.json().catch(() => null);
  return SAMPLE_REQUEST.safeParse(body).success;
}

// The sample has no device secret or photo, so it has no fields for them.
const samplePrescriptionSchema = savedPrescriptionSchema.omit({
  secretHash: true,
  photoPath: true,
});

/** R1.13: the ready-made result, with no call to Sarvam. */
export function sampleResponse(): Response {
  const prescription = samplePrescriptionSchema.parse(sample);
  return Response.json({ demo: true, label: TEXT.demoLabel, prescription });
}

export const isDemoMode = () => process.env.DEMO_MODE === "1";
