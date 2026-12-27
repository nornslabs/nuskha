import { handleToolRoute } from "@/lib/tools/registry";

export const POST = (request: Request) => handleToolRoute("book_lab_test", request);
