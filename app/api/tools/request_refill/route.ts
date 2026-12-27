import { handleToolRoute } from "@/lib/tools/registry";

export const POST = (request: Request) => handleToolRoute("request_refill", request);
