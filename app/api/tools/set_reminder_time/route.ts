import { handleToolRoute } from "@/lib/tools/registry";

export const POST = (request: Request) => handleToolRoute("set_reminder_time", request);
