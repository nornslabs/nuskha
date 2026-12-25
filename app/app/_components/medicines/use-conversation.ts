// Asking about the prescription on screen, and hearing the answers.
import { useEffect, useState } from "react";
import { TEXT } from "@/lib/text";
import { useClipPlayer, type Clip } from "../../_audio/use-clip-player";
import { useAnswerMode } from "../../_store/answer-mode";
import { answerHeard, clearError, sendQuestion, useStoredConversation, type Turn } from "../../_store/conversation";
import { PACES, useSpeed } from "../../_store/speed";
import { transcribeRecording } from "../ask-api";
import { answerFor, sampleTurns } from "./reply";
import type { Shown } from "./shown";
import { useRecorder } from "./use-recorder";

const ANSWER_KEY = "answer-";

export const isAnswerKey = (key: string | null) => key?.startsWith(ANSWER_KEY) ?? false;

/** Unsupported browsers count as tapped: asking takes a tap. */
const hasTapped = () => navigator.userActivation?.hasBeenActive ?? true;

/** A new answer is spoken as it arrives in Voice mode, and can be heard again. */
function useAnswerAudio(key: string, turns: readonly Turn[], unheard: number | null) {
  const player = useClipPlayer();
  const { play } = player;
  const mode = useAnswerMode();
  const rate = PACES[useSpeed()];
  const clip = (id: number, load: Clip["load"]): Clip => ({ key: `${ANSWER_KEY}${id}`, load, rate });
  const fresh = turns.find((turn) => turn.id === unheard);

  // From an effect, so an answer arriving after the screen is left stays silent.
  useEffect(() => {
    if (!fresh?.load) return;
    answerHeard(key);
    if (mode === "voice" && hasTapped()) play([{ key: `${ANSWER_KEY}${fresh.id}`, load: fresh.load, rate }]);
  }, [key, fresh, mode, rate, play]);

  const sounding = player.status === "loading" || player.status === "playing";

  return {
    isPlaying: (id: number) => sounding && player.key === `${ANSWER_KEY}${id}`,
    toggle: (id: number, load: Clip["load"]) =>
      sounding && player.key === `${ANSWER_KEY}${id}` ? player.stop() : play([clip(id, load)]),
    blocked: player.status === "failed" && isAnswerKey(player.key),
  };
}

/** A sample has no server: it answers with made-up replies and cannot record. */
export function useConversation(shown: Shown) {
  const { scan, conversation: key, language } = shown;
  const seed = scan ? [] : sampleTurns(shown);
  const stored = useStoredConversation(key, seed);
  const [draft, setDraft] = useState({ text: "", version: 0 });
  const [transcribing, setTranscribing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [microphoneOff, setMicrophoneOff] = useState(false);
  const audio = useAnswerAudio(key, stored.turns, stored.unheard);
  const pending = stored.pending || transcribing;

  function reset() {
    setProblem(null);
    clearError(key);
  }

  async function transcribe(recording: Blob) {
    if (!scan) return;
    if (!recording.size) return setProblem(TEXT.voice.notHeard);
    setTranscribing(true);
    reset();
    const heard = await transcribeRecording(scan, recording);
    // Put in the box, so it can be corrected before it is sent.
    if ("transcript" in heard) setDraft((old) => ({ text: heard.transcript, version: old.version + 1 }));
    else setProblem(heard.problem);
    setTranscribing(false);
  }

  const recorder = useRecorder({
    onRecorded: (recording) => void transcribe(recording),
    onUnavailable: () => setMicrophoneOff(true),
  });

  function send(text: string) {
    if (!text.trim() || pending) return;
    setProblem(null);
    setDraft((old) => ({ ...old, text: "" }));
    void sendQuestion({ key, seed, text, language, answer: () => answerFor(shown, text.trim()) });
  }

  return {
    turns: stored.turns,
    draft,
    pending,
    microphoneOff,
    send,
    error: problem ?? stored.error ?? (audio.blocked ? TEXT.chat.tapToHear : null),
    isPlaying: audio.isPlaying,
    toggle: audio.toggle,
    recording: recorder.recording,
    level: recorder.level,
    stopRecording: recorder.stop,
    speak: () => {
      if (!scan) return;
      reset();
      void recorder.toggle();
    },
    add: () => {
      if (scan) setProblem(TEXT.chat.addUnsupported);
    },
    closeMicrophoneOff: () => setMicrophoneOff(false),
  };
}

export type Conversation = ReturnType<typeof useConversation>;
