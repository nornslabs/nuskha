import { asksForSample, isDemoMode, sampleResponse } from "@/lib/demo";
import { refuseVisitor } from "@/lib/visitor-limit";

export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseVisitor(request, "scan");
  if (refusal) return refusal;

  if (await asksForSample(request)) {
    // R1.14: the sample exists only in demo mode.
    return isDemoMode() ? sampleResponse() : Response.json({ error: "not_found" }, { status: 404 });
  }
  // TODO: Parse and validate the upload, call the scan workflow, and return JSON.
  return Response.json({ todo: true }, { status: 501 });
}
