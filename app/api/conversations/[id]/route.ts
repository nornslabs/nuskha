import { secretMatches } from "@/lib/access";
import { comparePrescriptions } from "@/lib/scan/compare";
import { getServices } from "@/lib/services";
import { attachSessionCookie, DEFAULT_USER_PREFS, ensureSession } from "@/lib/session";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { id } = await context.params;
  const secret = request.headers.get("x-prescription-secret");
  const { sessionId, setCookie } = await ensureSession(request);
  const database = getServices().database;

  const conversation = await database.findConversation(id);
  if (!conversation) {
    return attachSessionCookie(Response.json({ error: "not_found" }, { status: 404 }), setCookie);
  }

  const scans = await database.listConversationScans(id);
  const secretAuthorized = Boolean(secret && scans.some((rx) => secretMatches(secret, rx.secretHash)));
  const sessionAuthorized = Boolean(conversation.sessionId && conversation.sessionId === sessionId);
  // If a secret header was explicitly supplied, it must match a scan in this conversation.
  const authorized = secret ? secretAuthorized : sessionAuthorized;
  if (!authorized) {
    return attachSessionCookie(Response.json({ error: "not_found" }, { status: 404 }), setCookie);
  }

  const [entries, storedPrefs] = await Promise.all([
    Promise.all(
      scans.map(async (rx) => ({
        id: rx.id,
        createdAt: rx.createdAt,
        person: rx.person,
        language: rx.language,
        status: rx.status,
        summary: rx.summary,
        explanationSummary: rx.explanationSummary,
        safetyLine: rx.safetyLine,
        medicines: rx.medicines,
        notSurePrescription: rx.notSurePrescription,
        turns: await database.listScanTurns(rx.id),
      })),
    ),
    database.getUserPrefs(conversation.sessionId ?? sessionId),
  ]);

  // Compare newest scan against all earlier scans in the same conversation.
  const newest = entries[0];
  const earlierMedicines = entries.slice(1).flatMap((entry) => entry.medicines);
  const comparison = newest ? comparePrescriptions(newest.medicines, earlierMedicines) : null;

  return attachSessionCookie(
    Response.json(
      {
        id: conversation.id,
        createdAt: conversation.createdAt,
        scans: entries,
        comparison,
        prefs: storedPrefs ?? DEFAULT_USER_PREFS,
        hasSavedPrefs: Boolean(storedPrefs),
      },
      { headers: { "Cache-Control": "no-store" } },
    ),
    setCookie,
  );
}
