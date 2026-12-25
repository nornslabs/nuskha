import "server-only";
import { z } from "zod";
import rejected from "@/fixtures/demo-rejection.json";
import clear from "@/fixtures/demo-result.json";
import unclear from "@/fixtures/demo-unclear.json";
import { DEMO_SAMPLES, type DemoSample } from "@/lib/demo-samples";
import { savedPrescriptionSchema } from "@/lib/records";
import { TEXT } from "@/lib/text";

/** What the app sends to see a ready-made result: nothing of the visitor's own. */
const SAMPLE_REQUEST = z.strictObject({ sample: z.enum(DEMO_SAMPLES) });

const RESULTS: Record<DemoSample, unknown> = { clear, unclear, bill: rejected };

/**
 * R1.14: the built-in sample asked for, else null. An upload, or a body carrying
 * anything else, is the visitor's own and never gets sample medicines.
 */
export async function askedSample(request: Request): Promise<DemoSample | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  const body: unknown = await request.json().catch(() => null);
  return SAMPLE_REQUEST.safeParse(body).data?.sample ?? null;
}

// A sample has no device secret or photo, so it has no fields for them.
const samplePrescriptionSchema = savedPrescriptionSchema.omit({
  secretHash: true,
  photoPath: true,
});

/** R1.13: the ready-made result, with no call to Sarvam. */
export function sampleResponse(sample: DemoSample): Response {
  const prescription = samplePrescriptionSchema.parse(RESULTS[sample]);
  return Response.json({ demo: true, label: TEXT.demoLabel, prescription });
}

export const isDemoMode = () => process.env.DEMO_MODE === "1";
