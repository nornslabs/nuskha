import { handleToolRoute } from "@/lib/tools/registry";

export async function POST(request: Request): Promise<Response> {
  return handleToolRoute("record_purchase", request);
}
