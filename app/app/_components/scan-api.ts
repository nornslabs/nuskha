import type { Language, Medicine } from "@/lib/records";
import type { PrescriptionComparison } from "@/lib/scan/compare";
import type { ScanPageSummary } from "@/lib/scan/types";
import type { ScanTurnRecord } from "@/lib/services/types";

export type { ScanPageSummary };

export type Scan = {
  id: string;
  secret: string;
  conversationId?: string | null;
  hydrated?: boolean;
  /** Of a duplicate: when the paper was first scanned. */
  createdAt?: string;
  duplicate?: boolean;
  duplicateStatus?: string;
  duplicatesRemoved?: number;
};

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
  language?: Language;
  status: "uploaded" | "checking" | "rejected" | "reading" | "explaining" | "ready" | "failed";
  summary: string | null;
  timedOut: boolean;
  notSurePrescription: boolean;
  partial: boolean;
  pages?: ScanPageSummary[];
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
  pages?: ScanPageSummary[];
  turns: ScanTurnRecord[];
};

export type ConversationResponse = {
  id: string;
  createdAt: string;
  scans: ConversationScanEntry[];
  comparison: PrescriptionComparison | null;
};

const EXPLAIN_ATTEMPTS = 90;
const RECORD_TIMEOUT_MS = 30_000;
const SPEECH_ATTEMPTS = 90;

let activeScan: Scan | null = null;

export type SpeechClip = "summary" | "safety" | { kind: "medicine"; index: number };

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

function setUrlParam(name: string, value: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", url.toString());
}

export function urlConversationId(): string | null {
  if (typeof window === "undefined") return null;
  const pathMatch = window.location.pathname.match(/^\/conversations\/([^/]+)/);
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);
  const params = new URLSearchParams(window.location.search);
  return params.get("conversation_id") ?? params.get("conversation");
}

export function savedConversationId(): string | null {
  return urlConversationId();
}

export function saveConversationId(id: string | null | undefined) {
  if (typeof window === "undefined" || !id) return;
  const target = `/conversations/${encodeURIComponent(id)}`;
  if (window.location.pathname !== target) {
    window.history.replaceState(window.history.state, "", target);
  }
}

export function forgetConversationId() {
  if (typeof window === "undefined") return;
  if (window.location.pathname.startsWith("/conversations/")) {
    window.history.replaceState(window.history.state, "", "/app");
  }
}

export function saveScan(scan: Scan) {
  activeScan = scan;
  if (scan.conversationId) {
    saveConversationId(scan.conversationId);
  } else {
    setUrlParam("scan", scan.id);
  }
}

export function forgetScan() {
  activeScan = null;
  setUrlParam("scan", null);
}

export async function uploadScan(
  files: File | File[],
  language: Language,
  conversationId?: string | null,
): Promise<Scan> {
  const form = new FormData();
  if (Array.isArray(files)) {
    for (const file of files) form.append("images[]", file);
  } else {
    form.set("file", files);
  }
  form.set("language", language);
  const targetConvId = conversationId?.trim() || null;
  if (targetConvId) form.set("conversation_id", targetConvId);
  const response = await fetch("/api/scan", { method: "POST", body: form });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? result.error ?? "upload_failed");
  if (typeof result.conversationId === "string") saveConversationId(result.conversationId);
  return {
    id: (result.id ?? result.scan_id) as string,
    secret: (result.secret as string | undefined) ?? "",
    conversationId: (result.conversationId as string | null | undefined) ?? targetConvId,
    createdAt: typeof result.createdAt === "string" ? result.createdAt : undefined,
    duplicate: Boolean(result.duplicate),
    duplicateStatus: typeof result.status === "string" ? result.status : undefined,
    duplicatesRemoved: typeof result.duplicates_removed === "number" ? result.duplicates_removed : 0,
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

// How long ago something was asked for is what the server is told, not when: the
// phone's clock may be wrong.
const msSince = (time: number) => Math.max(0, Date.now() - time);

/** True once the server no longer holds it. */
export async function deleteScan(account: string, scan: Scan): Promise<boolean> {
  const response = await fetch(`/api/scan/${scan.id}`, {
    method: "DELETE",
    headers: { "content-type": "application/json", "x-prescription-secret": scan.secret },
    body: JSON.stringify({ account }),
  });
  return response.ok || response.status === 404;
}

/** Deletes all that `account` had at `askedAt`. True once the server holds none of it. */
export async function deleteEverything(account: string, askedAt: number): Promise<boolean> {
  const response = await fetch("/api/conversations", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ account, waitedMs: msSince(askedAt) }),
  });
  return response.ok;
}

export type ChosenPerson = { person: string; chosenAt: number };

/** Saves who it is for. True once there is nothing left to send: saved, replaced by a newer choice, or never going to be. */
export async function savePerson(account: string, id: string, { person, chosenAt }: ChosenPerson): Promise<boolean> {
  const response = await fetch(`/api/scan/${id}/person`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ account, person, waitedMs: msSince(chosenAt) }),
  });
  return response.ok || response.status === 400 || response.status === 404;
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
  let failureStatus: number | null = null;
  let transientRetried = false;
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
    if ((response.status === 502 || response.status === 503 || response.status === 504) && !transientRetried) {
      transientRetried = true;
      failureStatus = response.status;
      await wait(1_500);
      continue;
    }
    if (!response.ok) {
      failureStatus = response.status;
      break;
    }
    return await response.blob();
  }
  if (!wanted()) return null;
  throw new Error(failureStatus ? `speech_unavailable:${failureStatus}` : "speech_unavailable");
}

/**
 * Has the summary recorded ahead of Play, and returns it. A failure is not
 * reported here: Play asks again, and says so and offers a retry when it cannot.
 */
export async function recordSummary(scan: Scan, pace: number, wanted: () => boolean): Promise<Blob | null> {
  return fetchSpeech(scan, "summary", pace, wanted, AbortSignal.timeout(RECORD_TIMEOUT_MS)).catch(() => null);
}
