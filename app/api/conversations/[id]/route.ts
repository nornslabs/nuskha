import { secretMatches } from "@/lib/access";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { comparePrescriptions } from "@/lib/scan/compare";
import { getServices } from "@/lib/services";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();

  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { id } = await context.params;
  const secret = request.headers.get("x-prescription-secret");
  const database = getServices().database;

  const conversation = await database.findConversation(id);
  if (!conversation) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  if (conversation.userId && conversation.userId !== user.id) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const scans = await database.listConversationScans(id);
  const ownedByUser = conversation.userId === user.id;
  const authorized = ownedByUser || Boolean(secret && scans.some((rx) => secretMatches(secret, rx.secretHash)));
  if (!authorized) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const [allTurns, allPages] = await Promise.all([
    database.listScanTurnsForScans(scans.map((rx) => rx.id)),
    Promise.all(scans.map((rx) => database.listScanPages(rx.id))),
  ]);
  const turnsByScan = new Map<string, typeof allTurns>();
  for (const turn of allTurns) {
    const list = turnsByScan.get(turn.scanId) ?? [];
    list.push(turn);
    turnsByScan.set(turn.scanId, list);
  }

  const entries = scans.map((rx, idx) => ({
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
    pages: (allPages[idx] ?? []).map((p) => ({
      page_index: p.pageIndex,
      status: p.status,
      doc_type: p.docType,
      error: p.error,
    })),
    turns: turnsByScan.get(rx.id) ?? [],
  }));

  // Compare newest scan against all earlier scans in the same conversation.
  const newest = entries[0];
  const earlierMedicines = entries.slice(1).flatMap((entry) => entry.medicines);
  const comparison = newest ? comparePrescriptions(newest.medicines, earlierMedicines) : null;

  return Response.json(
    {
      id: conversation.id,
      createdAt: conversation.createdAt,
      scans: entries,
      comparison,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
