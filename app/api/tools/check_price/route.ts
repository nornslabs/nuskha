import { handleToolRoute } from "@/lib/tools/registry";

export const POST = (request: Request) => handleToolRoute("check_price", request);
