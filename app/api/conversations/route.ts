import { getServices } from "@/lib/services";
import { attachSessionCookie, ensureSession } from "@/lib/session";
import { refuseVisitor } from "@/lib/visitor-limit";

export async function GET(request: Request): Promise<Response> {
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;

  const { sessionId, setCookie } = await ensureSession(request);
  const database = getServices().database;
  const conversations = await database.listConversationsBySession(sessionId);

  const items = await Promise.all(
    conversations.map(async (conv) => {
      const scans = await database.listConversationScans(conv.id);
      const newest = scans[0] ?? null;
      return {
        id: conv.id,
        createdAt: conv.createdAt,
        scanCount: scans.length,
        latestScan: newest
          ? {
              id: newest.id,
              createdAt: newest.createdAt,
              person: newest.person,
              language: newest.language,
              status: newest.status,
              summary: newest.summary,
              explanationSummary: newest.explanationSummary,
              safetyLine: newest.safetyLine,
              medicines: newest.medicines,
              notSurePrescription: newest.notSurePrescription,
            }
          : null,
      };
    }),
  );

  return attachSessionCookie(
    Response.json(
      { conversations: items },
      { headers: { "Cache-Control": "no-store" } },
    ),
    setCookie,
  );
}
