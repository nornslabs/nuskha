import { z } from "zod";
import { exactAllergyMatch } from "@/lib/agent/memory";
import { askCopy } from "@/lib/answer/copy";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { NO_STORE } from "@/lib/no-store";
import { languageSchema, personLabelSchema } from "@/lib/records";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

const saveSchema = z.strictObject({
  person: personLabelSchema,
  kind: z.enum(["allergy", "condition", "routine", "preference", "other"]),
  fact: z.string().trim().min(1).max(300),
  replaceId: z.string().uuid().optional(),
  sourceTurnId: z.string().uuid().optional(),
  scanId: z.string().min(1).max(128).optional(),
  language: languageSchema.optional(),
});

const toggleSchema = z.strictObject({
  memoryEnabled: z.boolean(),
  deleteExisting: z.boolean().optional(),
});

/** R12.36: Lists the authenticated user's memory toggle, facts, and episodes. */
export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  try {
    const database = getServices().database;
    const [prefs, facts, episodes] = await Promise.all([
      database.getPrefs(user.id),
      database.listMemoryFacts(user.id),
      database.listMemoryEpisodes(user.id),
    ]);
    return Response.json(
      { memoryEnabled: prefs?.memoryEnabled ?? false, facts, episodes },
      NO_STORE,
    );
  } catch (error) {
    console.error(`memory GET: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, ...NO_STORE });
  }
}

/** R12.28, R12.33, R12.34: Saves a suggested fact only when the user taps Save. */
export async function POST(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid_request" }, { status: 400, ...NO_STORE });

  const { person, kind, fact, replaceId, sourceTurnId, scanId, language = "en-IN" } = parsed.data;
  try {
    const database = getServices().database;
    await database.upsertPrefs(user.id, { memoryEnabled: true });
    const saved = await database.saveMemoryFact({
      userId: user.id,
      person,
      kind,
      fact,
      replaceId: replaceId ?? null,
      sourceTurnId: sourceTurnId ?? null,
    });

    const copy = askCopy(language);
    let allergyMatch: string | null = null;
    if (kind === "allergy" && scanId) {
      const scan = await database.findPrescription(scanId);
      if (scan && scan.userId === user.id) {
        const matched = exactAllergyMatch(fact, scan.medicines);
        if (matched) allergyMatch = copy.allergyMatchWarning(matched);
      }
    }

    return Response.json(
      {
        fact: saved,
        ...(kind === "allergy" ? { notice: copy.allergySavedNotice } : {}),
        ...(allergyMatch ? { allergyMatch } : {}),
      },
      NO_STORE,
    );
  } catch (error) {
    console.error(`memory POST: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, ...NO_STORE });
  }
}

/** R12.38: Turns memory on or off, optionally deleting saved facts when turning off. */
export async function PATCH(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const parsed = toggleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid_request" }, { status: 400, ...NO_STORE });

  try {
    const database = getServices().database;
    await database.upsertPrefs(user.id, { memoryEnabled: parsed.data.memoryEnabled });
    if (!parsed.data.memoryEnabled && parsed.data.deleteExisting) {
      await database.deleteAllMemory(user.id);
    }
    return Response.json({ memoryEnabled: parsed.data.memoryEnabled }, NO_STORE);
  } catch (error) {
    console.error(`memory PATCH: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, ...NO_STORE });
  }
}

/** R12.36: Deletes all saved facts and episodes for the authenticated user. */
export async function DELETE(request: Request): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  try {
    await getServices().database.deleteAllMemory(user.id);
    return Response.json({ deleted: true }, NO_STORE);
  } catch (error) {
    console.error(`memory DELETE: unavailable (${errorCode(error)})`);
    return Response.json({ error: "unavailable" }, { status: 503, ...NO_STORE });
  }
}
