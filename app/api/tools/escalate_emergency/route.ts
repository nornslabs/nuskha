import { handleToolRoute } from "@/lib/tools/registry";

export const POST = (request: Request) => handleToolRoute("escalate_emergency", request);
