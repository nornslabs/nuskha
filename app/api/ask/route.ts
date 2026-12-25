import { refuseVisitor } from "@/lib/visitor-limit";

// TODO: Parse and validate the question, call the answer workflow, and return JSON.
export async function POST(request: Request): Promise<Response> {
  const refusal = await refuseVisitor(request, "ask");
  if (refusal) return refusal;
  return Response.json({ todo: true }, { status: 501 });
}
