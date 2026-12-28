import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { createReading } from "@/lib/tools/store";
import { refuseVisitor } from "@/lib/visitor-limit";

const ReadingSchema = z.object({
  kind: z.enum(["bp", "sugar"]),
  value: z.string().trim().min(1).max(32),
  takenAt: z.string().datetime().optional(),
});

const BP_PATTERN = /^\d{2,3}\s*\/\s*\d{2,3}$/;
const SUGAR_PATTERN = /^\d{2,3}(\.\d{1,2})?$/;

export async function POST(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ReadingSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid reading input." }, { status: 400 });
  }

  const { kind, value, takenAt } = parsed.data;
  const cleanValue = kind === "bp" ? value.replace(/\s+/g, "") : value;
  const isValid = kind === "bp" ? BP_PATTERN.test(cleanValue) : SUGAR_PATTERN.test(cleanValue);
  if (!isValid) {
    return Response.json(
      { error: kind === "bp" ? "Enter BP like 120/80." : "Enter sugar like 110." },
      { status: 400 },
    );
  }

  const reading = await createReading({
    userId: user.id,
    kind,
    value: cleanValue,
    takenAt,
  });

  return Response.json({ reading }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
