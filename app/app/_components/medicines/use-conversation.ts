"use client";

// The questions and answers about one prescription. Nothing is saved: leaving
// the screen forgets them.
import { useEffect, useRef, useState } from "react";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { useClipPlayer } from "../../_audio/use-clip-player";
import { askQuestion, transcribeRecording, type Answer, type Source } from "../ask-api";
import type { Scan } from "../scan-api";
import { useRecorder } from "./use-recorder";

export type Turn = {
  id: number;
  from: "patient" | "nuskha";
  text: string;
  language: Language;
  sources?: Source[];
  audio?: string | null;
};

const ANSWER_KEY = "answer-";

export const isAnswerKey = (key: string | null) => key?.startsWith(ANSWER_KEY) ?? false;

function wav(base64: string): Blob {
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "audio/wav" });
}

/** A new answer is spoken as it arrives, and can be heard again. */
function useAnswerAudio() {
  const player = useClipPlayer();
  const { play } = player;
  const [cue, setCue] = useState<{ id: number; audio: string } | null>(null);

  function hear(id: number, audio: string) {
    play([{ key: `${ANSWER_KEY}${id}`, load: () => Promise.resolve(wav(audio)) }]);
  }

  // From an effect, so an answer arriving after the screen is left stays silent.
  useEffect(() => {
    if (cue) play([{ key: `${ANSWER_KEY}${cue.id}`, load: () => Promise.resolve(wav(cue.audio)) }]);
  }, [cue, play]);

  const blocked = player.status === "failed" && isAnswerKey(player.key);
  return { hear, announce: setCue, blocked };
}

/** `scan` is null for sample data, which has no server to ask. */
export function useConversation(scan: Scan | null, language: Language) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState({ text: "", version: 0 });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [microphoneOff, setMicrophoneOff] = useState(false);
  const nextId = useRef(0);
  const audio = useAnswerAudio();

  async function transcribe(recording: Blob) {
    if (!scan) return;
    if (!recording.size) return setError(TEXT.voice.notHeard);
    setPending(true);
    setError(null);
    const heard = await transcribeRecording(scan, recording);
    // Put in the box, so it can be corrected before it is sent.
    if ("transcript" in heard) setDraft((old) => ({ text: heard.transcript, version: old.version + 1 }));
    else setError(heard.problem);
    setPending(false);
  }

  const recorder = useRecorder({
    onRecorded: (recording) => void transcribe(recording),
    onUnavailable: () => setMicrophoneOff(true),
  });

  function add(turn: Omit<Turn, "id">): number {
    const id = ++nextId.current;
    setTurns((old) => [...old, { ...turn, id }]);
    return id;
  }

  function addAnswer({ text, language, sources, audio: speech }: Answer) {
    const id = add({ from: "nuskha", text, language, sources, audio: speech });
    if (speech) audio.announce({ id, audio: speech });
    else setError(TEXT.chat.noSpeech);
  }

  async function send(question: string) {
    const text = question.trim();
    if (!scan || !text || pending) return;
    setError(null);
    setDraft((old) => ({ ...old, text: "" }));
    add({ from: "patient", text, language });
    setPending(true);
    try {
      addAnswer(await askQuestion(scan, text));
    } catch {
      setError(TEXT.chat.failed);
    } finally {
      setPending(false);
    }
  }

  return {
    turns, draft, pending, microphoneOff, send,
    error: error ?? (audio.blocked ? TEXT.chat.tapToHear : null),
    hear: audio.hear,
    recording: recorder.recording,
    level: recorder.level,
    stopRecording: recorder.stop,
    speak: () => {
      if (!scan) return;
      setError(null);
      void recorder.toggle();
    },
    add: () => { if (scan) setError(TEXT.chat.addUnsupported); },
    closeMicrophoneOff: () => setMicrophoneOff(false),
  };
}

export type Conversation = ReturnType<typeof useConversation>;
