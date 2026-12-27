// Where an answer comes from: the server for a real prescription, made up for a sample.
import { isGrounded } from "@/lib/answer/grounded";
import type { AskProgress } from "@/lib/answer/progress";
import { silentClip } from "../../_audio/silent-clip";
import { sampleAnswer } from "../../_sample/answer";
import type { Reply, Turn } from "../../_store/conversation";
import { askQuestion } from "../ask-api";
import type { Shown } from "./shown";

function wav(base64: string): Blob {
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "audio/wav" });
}

export async function answerFor(
  shown: Shown,
  question: string,
  answerLanguage?: Shown["language"],
  onProgress?: (progress: AskProgress) => void,
): Promise<Reply> {
  if (!shown.scan) return { ...sampleAnswer(shown.medicines, shown.language, question), load: silentClip };
  const { turnId, kind, text, language, sources, audio, parts, offeredAction, memorySuggestion } = await askQuestion(shown.scan, question, shown, answerLanguage, onProgress);
  return {
    turnId,
    text,
    language,
    sources,
    kind,
    parts,
    offeredAction,
    memorySuggestion,
    grounded: isGrounded({ kind, parts }),
    load: audio ? () => Promise.resolve(wav(audio)) : null,
  };
}

/** The questions a sample already holds, each answer with the line it rests on. */
export function sampleTurns({ messages, language }: Shown): Turn[] {
  return messages.map(({ sender, text, originalLine, grounded }, index) => ({
    id: index + 1,
    from: sender,
    text,
    language,
    grounded,
    sources: originalLine ? [{ medicine: "", originalLine }] : [],
    load: sender === "nuskha" ? silentClip : null,
  }));
}
