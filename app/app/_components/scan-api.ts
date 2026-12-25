import type { Language, Medicine } from "@/lib/records";
import type { PrescriptionComparison } from "@/lib/scan/compare";
import type { ScanTurnRecord } from "@/lib/services/types";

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
};

const DEVICE_SCAN_KEY = "nuskha.active-scan.v1";
const CONVERSATION_KEY = "nuskha.conversation-id.v1";
const EXPLAIN_ATTEMPTS = 90;
const RECORD_TIMEOUT_MS = 30_000;
const SPEECH_ATTEMPTS = 90;

export type SpeechClip = "summary" | "safety" | { kind: "medicine"; index: number };

export function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

export function savedScan(): Scan | null {
  try {
    const value = window.localStorage.getItem(DEVICE_SCAN_KEY);
    if (!value) return null;
    const saved = JSON.parse(value) as Partial<Scan>;
    if (typeof saved.id === "string" && typeof saved.secret === "string") {
      return {
        id: saved.id,
        secret: saved.secret,
        ...(typeof saved.conversationId === "string" ? { conversationId: saved.conversationId } : {}),
      };
    }
  } catch {
    // Unreadable, so it is removed below.
  }
  forgetScan();
  return null;
}

export function urlScanId(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("scan");
}

function setScanUrlParam(id: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("scan", id);
  else url.searchParams.delete("scan");
  window.history.replaceState(window.history.state, "", url.toString());
}

export function urlConversationId(): string | null {
  if (typeof window === "undefined") return null;
  const pathMatch = window.location.pathname.match(/^\/conversations\/([^/]+)/);
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);
  return new URLSearchParams(window.location.search).get("conversation");
}

export function savedConversationId(): string | null {
  const fromUrl = urlConversationId();
  if (fromUrl) return fromUrl;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(CONVERSATION_KEY) || null;
  } catch {
    return null;
  }
}

export function saveConversationId(id: string | null | undefined) {
  if (typeof window === "undefined" || !id) return;
  window.localStorage.setItem(CONVERSATION_KEY, id);
}

export function forgetConversationId() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(CONVERSATION_KEY);
}

export function saveScan(scan: Scan) {
  window.localStorage.setItem(DEVICE_SCAN_KEY, JSON.stringify(scan));
  if (scan.conversationId) saveConversationId(scan.conversationId);
  setScanUrlParam(scan.id);
}

export function forgetScan() {
  window.localStorage.removeItem(DEVICE_SCAN_KEY);
  setScanUrlParam(null);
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
  const response = await fetch("/api/scan", { method: "POST", body: form });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "upload_failed");
  if (typeof result.conversationId === "string") saveConversationId(result.conversationId);
  return {
    id: result.id as string,
    secret: result.secret as string,
    conversationId: (result.conversationId as string | null | undefined) ?? targetConvId,
  };
}

export async function fetchConversation(conversationId: string, secret: string): Promise<ConversationResponse> {
  const response = await fetch(`/api/conversations/${conversationId}`, {
    headers: { "x-prescription-secret": secret },
    cache: "no-store",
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
