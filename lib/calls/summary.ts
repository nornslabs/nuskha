// Per-call summary generator. Uses ONLY that one call's transcript, variables,
// status, and duration — never the scan, chat turns, or other calls.
import "server-only";
import { explain, speak } from "@/lib/sarvam/calls";
import type { SpeakRequest } from "@/lib/services/types";
import { VOICE_BY_LANGUAGE } from "@/lib/voices";
import { findCallAttemptForSummary, saveCallAttemptSummary } from "@/lib/tools/store";

const CALL_SUMMARY_PROMPT = [
  "You are summarising one phone call between a patient and a medicine reminder agent.",
  "Write 2 to 4 short sentences in plain English.",
  "Say what the agent asked, what the patient answered (taken, not taken, stopped, unclear),",
  "any side effect or question the patient raised, and whether the patient asked for anything",
  "(a callback, a refill, a booking). If the patient mentioned a side effect, say so.",
  "Do not give advice. Do not add a dose, a strength or a timing that is not in the transcript.",
  "End with: confirm with your doctor or pharmacist.",
].join(" ");

export type CallSummaryResult =
  | { ok: true; attemptId: string; summary: string; generatedAt: string; audio: string | null }
  | { ok: false; reason: "no_transcript"; summary: "call not answered" };

function hasTranscriptContent(transcript: unknown): boolean {
  if (!transcript) return false;
  if (Array.isArray(transcript)) return transcript.length > 0;
  if (typeof transcript === "string") return transcript.trim().length > 0;
  return Object.keys(transcript as object).length > 0;
}

async function synthesise(text: string): Promise<string | null> {
  try {
    const response = await speak({
      text: text.slice(0, 2_400),
      language_code: "en-IN",
      speaker: VOICE_BY_LANGUAGE["en-IN"] as SpeakRequest["speaker"],
      pace: 1,
      output_audio_codec: "wav",
    });
    const audio = response.audios?.[0];
    return audio ? `data:audio/wav;base64,${audio}` : null;
  } catch (error) {
    console.warn("call-summary: speech failed", error instanceof Error ? error.name : "unknown");
    return null;
  }
}

export async function generateCallSummary(
  attemptId: string,
  userId: string,
): Promise<CallSummaryResult | null> {
  const attempt = await findCallAttemptForSummary(attemptId, userId);
  if (!attempt) return null;

  if (attempt.status === "no_answer" || !hasTranscriptContent(attempt.transcript)) {
    return { ok: false, reason: "no_transcript", summary: "call not answered" };
  }

  const callData = {
    status: attempt.status,
    duration: attempt.duration,
    interaction_transcript: attempt.transcript,
    variables: attempt.variables,
  };

  const response = await explain({
    messages: [
      { role: "system", content: CALL_SUMMARY_PROMPT },
      { role: "user", content: JSON.stringify(callData) },
    ],
    temperature: 0.2,
    reasoning_effort: null,
    max_tokens: 200,
  });

  const summary = response.choices[0]?.message.content?.trim();
  if (!summary) throw new Error("call summary returned empty text");

  const saved = await saveCallAttemptSummary(attemptId, userId, summary);
  const audio = await synthesise(summary);

  return {
    ok: true,
    attemptId,
    summary: saved.summary,
    generatedAt: saved.summaryGeneratedAt,
    audio,
  };
}
