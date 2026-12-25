import { z } from "zod";
import { languageSchema } from "@/lib/records";
import { getServices } from "@/lib/services";
import { attachSessionCookie, DEFAULT_USER_PREFS, ensureSession } from "@/lib/session";

const prefsPatchSchema = z.strictObject({
  language: languageSchema.optional(),
  answerMode: z.enum(["voice", "text"]).optional(),
  speed: z.enum(["slow", "normal", "fast"]).optional(),
  textSize: z.enum(["small", "medium", "large"]).optional(),
});

export async function GET(request: Request): Promise<Response> {
  const { sessionId, setCookie } = await ensureSession(request);
  const stored = await getServices().database.getUserPrefs(sessionId);
  const response = Response.json(
    {
      prefs: stored ?? DEFAULT_USER_PREFS,
      hasSavedPrefs: Boolean(stored),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  return attachSessionCookie(response, setCookie);
}

async function updatePrefs(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_prefs" }, { status: 400 });
  }
  const parsed = prefsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_prefs" }, { status: 400 });
  }
  const { sessionId, setCookie } = await ensureSession(request);
  const prefs = await getServices().database.saveUserPrefs(sessionId, parsed.data);
  return attachSessionCookie(
    Response.json({ prefs, hasSavedPrefs: true }, { headers: { "Cache-Control": "no-store" } }),
    setCookie,
  );
}

export const PATCH = updatePrefs;
export const PUT = updatePrefs;
