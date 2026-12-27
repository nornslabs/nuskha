// Asking about a prescription: a typed question, or a recording to put into words.
import type { MemorySuggestion } from "@/lib/agent/memory";
import { ASK_STREAM_TYPE, readProgress, type AskProgress } from "@/lib/answer/progress";
import type { AnswerKind, AnswerPart, Language, Medicine, OfferedAction, PaperLine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import type { Scan } from "./scan-api";

export type Answer = {
  turnId?: string;
  kind: AnswerKind;
  text: string;
  sources: PaperLine[];
  language: Language;
  /** A WAV in base64. Null when speech is unavailable. */
  audio: string | null;
  /** Each part with where it came from. Only from the agent. */
  parts?: readonly AnswerPart[];
  /** Action button offered by the agent for the patient to tap. */
  offeredAction?: OfferedAction;
  /** Fact suggested by the agent for the patient to Save or Not now. */
  memorySuggestion?: MemorySuggestion;
};

/** What the phone has, sent with a question in case the server's copy has expired (R7.6). */
export type Fallback = { language: Language; medicines: readonly Medicine[] };

/** The answer, whether it came at once or at the end of a stream that told of each step. */
async function finished(response: Response, onProgress: (progress: AskProgress) => void = () => {}) {
  const isStream = response.headers.get("content-type")?.startsWith(ASK_STREAM_TYPE);
  if (!isStream || !response.body) return { ok: response.ok, body: await response.json() as unknown };
  const last = await readProgress(response.body, onProgress);
  return last ? { ok: last.status < 400, body: last.body } : { ok: false, body: {} };
}

export async function askQuestion(
  scan: Scan,
  question: string,
  { language, medicines }: Fallback,
  answerLanguage?: Language,
  onProgress?: (progress: AskProgress) => void,
): Promise<Answer> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...(onProgress ? { accept: `application/json, ${ASK_STREAM_TYPE}` } : {}),
  };
  if (scan.secret) headers["x-prescription-secret"] = scan.secret;
  const response = await fetch("/api/ask", {
    method: "POST",
    headers,
    body: JSON.stringify({ id: scan.id, question, language, medicines, ...(answerLanguage ? { answerLanguage } : {}) }),
  });
  const { ok, body } = await finished(response, onProgress);
  const result = body as Answer & { error?: string };
  if (!ok) throw new Error(result.error ?? "ask_unavailable");
  return result;
}

/** A recording as the server takes it: an audio type, and a name that matches it. */
function audioFile(recording: Blob): [Blob, string] {
  const type = recording.type.startsWith("audio/") ? recording.type : "audio/webm";
  const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
  const blob = recording.type === type ? recording : new Blob([recording], { type });
  return [blob, `question-audio.${extension}`];
}

/** The words heard, or what to tell the patient instead. */
export async function transcribeRecording(
  scan: Scan,
  audio: Blob,
): Promise<{ transcript: string; detectedLanguage?: Language } | { problem: string }> {
  const form = new FormData();
  form.set("id", scan.id);
  form.set("audio", ...audioFile(audio));
  try {
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: { "x-prescription-secret": scan.secret },
      body: form,
    });
    const result = await response.json() as { transcript?: string; detectedLanguage?: Language; message?: string };
    if (response.ok && result.transcript) {
      return { transcript: result.transcript, detectedLanguage: result.detectedLanguage };
    }
    return { problem: result.message ?? TEXT.voice.unavailable };
  } catch {
    return { problem: TEXT.voice.unavailable };
  }
}
