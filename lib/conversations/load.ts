import "server-only";
import { comparePrescriptions, type PrescriptionComparison } from "@/lib/scan/compare";
import type { SavedPrescription } from "@/lib/records";
import type { ScanPageSummary } from "@/lib/scan/types";
import { getServices } from "@/lib/services";
import type { ScanTurnRecord } from "@/lib/services/types";

export type LoadedConversationScan = {
  id: string;
  createdAt: string;
  person: SavedPrescription["person"];
  language: SavedPrescription["language"];
  status: SavedPrescription["status"];
  summary: string | null;
  explanationSummary: string | null;
  safetyLine: string | null;
  medicines: SavedPrescription["medicines"];
  notSurePrescription: boolean;
  pages: ScanPageSummary[];
  turns: ScanTurnRecord[];
};

export type LoadedConversation = {
  id: string;
  createdAt: string;
  scans: LoadedConversationScan[];
  comparison: PrescriptionComparison | null;
};

export async function loadConversationForUser(
  conversationId: string,
  userId: string,
): Promise<LoadedConversation | null> {
  const database = getServices().database;
  const conversation = await database.findConversation(conversationId);
  if (!conversation) return null;
  if (conversation.userId && conversation.userId !== userId) return null;

  const scans = await database.listConversationScans(conversationId);
  const ownedScans = scans.filter((rx) => !rx.userId || rx.userId === userId);
  const [allTurns, allPages] = await Promise.all([
    database.listScanTurnsForScans(ownedScans.map((rx) => rx.id)),
    Promise.all(ownedScans.map((rx) => database.listScanPages(rx.id))),
  ]);
  const turnsByScan = new Map<string, ScanTurnRecord[]>();
  for (const turn of allTurns) {
    const list = turnsByScan.get(turn.scanId) ?? [];
    list.push(turn);
    turnsByScan.set(turn.scanId, list);
  }

  const entries: LoadedConversationScan[] = ownedScans.map((rx, idx) => ({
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

  const newest = entries[0];
  const earlierMedicines = entries.slice(1).flatMap((entry) => entry.medicines);
  const comparison = newest ? comparePrescriptions(newest.medicines, earlierMedicines) : null;

  return {
    id: conversation.id,
    createdAt: conversation.createdAt,
    scans: entries,
    comparison,
  };
}
