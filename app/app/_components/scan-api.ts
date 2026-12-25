import type { Language, Medicine } from "@/lib/records";
import type { PrescriptionComparison } from "@/lib/scan/compare";
import type { ScanTurnRecord, UserPrefs } from "@/lib/services/types";

export type Scan = { id: string; secret: string; conversationId?: string | null };

export type Explanation = {
  language: Language;
  summary: string;
  safetyLine: string;
  medicines: Medicine[];
  notSurePrescription: boolean;
  partial: boolean;
  turns?: ScanTurnRecord[];
};

export type ScanResponse = {
  id?: string;
  conversationId?: string | null;
  status: "uploaded" | "checking" | "rejected" | "reading" | "ready" | "failed";
  summary: string | null;
  timedOut: boolean;
  notSurePrescription: boolean;
  partial: boolean;
  turns?: ScanTurnRecord[];
  explanation?: Explanation;
};

export type ConversationScanEntry = {
  id: string;
  createdAt: string;
  person: string | null;
  language: Language;
  status: ScanResponse["status"];
  summary: string | null;
  explanationSummary: string | null;
  safetyLine: string | null;
  medicines: Medicine[];
  notSurePrescription: boolean;
  turns: ScanTurnRecord[];
};

export type ConversationResponse = {
  id: string;
  createdAt: string;
  scans: ConversationScanEntry[];
  comparison: PrescriptionComparison | null;
  prefs?: UserPrefs;
  hasSavedPrefs?: boolean;
};

export type ConversationSummary = {
  id: string;
  createdAt: string;
  scanCount: number;
  latestScan: Omit<ConversationScanEntry, "turns"> | null;
};

const EXPLAIN_ATTEMPTS = 90;
const RECORD_TIMEOUT_MS = 30_000;
const SPEECH_ATTEMPTS = 90;

export type SpeechClip = "summary" | "safety" | { kind: "medicine"; index: number };

// Current open scan held strictly in memory for this tab (never in browser storage).
let activeScan: Scan | null = null;

export function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

export function savedScan(): Scan | null {
  return activeScan;
}

export function urlScanId(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("scan");
}

function updateBrowserUrl(scan: Scan | null) {
  if (typeof window === "undefined") return;
  if (scan?.conversationId) {
    const target = `/conversations/${encodeURIComponent(scan.conversationId)}`;
    if (window.location.pathname !== target || window.location.search) {
      window.history.replaceState(window.history.state, "", target);
    }
    return;
  }
  const url = new URL(window.location.href);
  if (scan?.id) {
    url.searchParams.set("scan", scan.id);
    window.history.replaceState(window.history.state, "", url.toString());
    return;
  }
  if (url.pathname.startsWith("/conversations/")) {
    window.history.replaceState(window.history.state, "", "/app");
    return;
  }
  if (url.searchParams.has("scan")) {
    url.searchParams.delete("scan");
    window.history.replaceState(window.history.state, "", url.toString());
  }
}

export function urlConversationId(): string | null {
  if (typeof window === "undefined") return null;
  const pathMatch = window.location.pathname.match(/^\/conversations\/([^/]+)/);
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);
  return new URLSearchParams(window.location.search).get("conversation");
}

export function saveScan(scan: Scan) {
  activeScan = scan;
  updateBrowserUrl(scan);
}

export function forgetScan() {
  activeScan = null;
  updateBrowserUrl(null);
}

export async function uploadScan(
  file: File,
  language: Language,
  conversationId?: string | null,
): Promise<Scan> {
  const form = new FormData();
  form.set("file", file);
  form.set("language", language);
  const targetConvId = conversationId?.trim() || null;
  if (targetConvId) form.set("conversation_id", targetConvId);
  const response = await fetch("/api/scan", {
    method: "POST",
    body: form,
    credentials: "same-origin",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "upload_failed");
  return {
    id: result.id as string,
    secret: result.secret as string,
    conversationId: (result.conversationId as string | null | undefined) ?? targetConvId,
  };
}

export async function fetchConversations(): Promise<ConversationSummary[]> {
  const response = await fetch("/api/conversations", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("conversations_unavailable");
  const data = (await response.json()) as { conversations?: ConversationSummary[] };
  return data.conversations ?? [];
}

export async function fetchConversation(
  conversationId: string,
  secret?: string | null,
): Promise<ConversationResponse> {
  const headers: Record<string, string> = {};
  if (secret) headers["x-prescription-secret"] = secret;
  const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    headers,
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("conversation_unavailable");
  return (await response.json()) as ConversationResponse;
}

/** True once the server no longer holds it. */
export async function deleteScan(scan: Scan): Promise<boolean> {
  try {
    const response = await fetch(`/api/scan/${scan.id}`, {
      method: "DELETE",
      headers: { "x-prescription-secret": scan.secret },
      credentials: "same-origin",
    });
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

export async function fetchScan(scan: Scan): Promise<ScanResponse> {
  const response = await fetch(`/api/scan/${scan.id}`, {
    headers: { "x-prescription-secret": scan.secret },
    cache: "no-store",
    credentials: "same-origin",
  });
  if (response.status === 404) throw new Error("scan_not_found");
  if (!response.ok) throw new Error("scan_unavailable");
  return await response.json() as ScanResponse;
}

/** The phone is offline, or the server has let its copy go. */
export const isOutOfReach = (error: unknown) =>
  error instanceof TypeError || (error instanceof Error && error.message === "scan_not_found");

/** Asks the server to retry, or to read a refused photo anyway. */
export async function continueScan(scan: Scan, body: { retry: true } | { confirmed: true }): Promise<void> {
  const response = await fetch(`/api/scan/${scan.id}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-prescription-secret": scan.secret },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("scan_not_continued");
}

/** Waits for the explanation in `language`. Null when the caller no longer wants it. */
export async function fetchExplanation(scan: Scan, language: Language, wanted: () => boolean): Promise<Explanation | null> {
  for (let attempt = 0; attempt < EXPLAIN_ATTEMPTS && wanted(); attempt += 1) {
    const response = await fetch(`/api/scan/${scan.id}/explain`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-prescription-secret": scan.secret },
      body: JSON.stringify({ language }),
      credentials: "same-origin",
    });
    if (response.status === 202) {
      await wait(1_000);
      continue;
    }
    if (response.status === 404) throw new Error("scan_not_found");
    if (!response.ok) break;
    return await response.json() as Explanation;
  }
  if (!wanted()) return null;
  throw new Error("explanation_unavailable");
}

/** Waits for one clip's audio. Null when the caller no longer wants it. */
export async function fetchSpeech(
  scan: Scan,
  clip: SpeechClip,
  pace: number,
  wanted: () => boolean,
  signal?: AbortSignal,
): Promise<Blob | null> {
  for (let attempt = 0; attempt < SPEECH_ATTEMPTS && wanted(); attempt += 1) {
    const response = await fetch(`/api/scan/${scan.id}/speech`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-prescription-secret": scan.secret },
      body: JSON.stringify({ clip, pace }),
      credentials: "same-origin",
      signal,
    });
    if (response.status === 202) {
      await wait(1_000);
      continue;
    }
    if (!response.ok) break;
    return await response.blob();
  }
  if (!wanted()) return null;
  throw new Error("speech_unavailable");
}

/**
 * Has the summary recorded ahead of Play, and returns it. A failure is not
 * reported here: Play asks again, and says so and offers a retry when it cannot.
 */
export async function recordSummary(scan: Scan, pace: number, wanted: () => boolean): Promise<Blob | null> {
  return fetchSpeech(scan, "summary", pace, wanted, AbortSignal.timeout(RECORD_TIMEOUT_MS)).catch(() => null);
}
