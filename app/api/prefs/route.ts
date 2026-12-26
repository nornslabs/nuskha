import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { languageSchema } from "@/lib/records";
import { getServices } from "@/lib/services";

const patchSchema = z.strictObject({
  language: languageSchema.optional(),
  answerMode: z.enum(["voice", "text"]).optional(),
});

export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const prefs = await getServices().database.getPrefs(user.id);
  return Response.json(
    {
      language: prefs?.language ?? null,
      answerMode: prefs?.answerMode ?? "voice",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_prefs" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_prefs" }, { status: 400 });
  }

  const saved = await getServices().database.upsertPrefs(user.id, parsed.data);
  return Response.json(
    {
      language: saved.language,
      answerMode: saved.answerMode,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
