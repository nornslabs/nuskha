"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import { Message } from "@/components/design/Message";
import { MessageBox } from "@/components/design/MessageBox";
import type { Language, Medicine } from "@/lib/records";

type Source = { medicine: string; originalLine: string };
type AskResponse = {
  kind: "answer" | "refusal" | "clarify" | "urgent";
  text: string;
  sources: Source[];
  language: Language;
  audio: string | null;
};
type ConversationMessage = {
  id: number;
  from: "patient" | "nuskha";
  text: string;
  language: Language;
  kind?: AskResponse["kind"];
  sources?: Source[];
  audio?: string | null;
};
type Recording = {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: BlobPart[];
  cancelled: boolean;
  context: AudioContext | null;
  frame: number | null;
};

function preferredAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function VoiceLevel({ level }: { level: number }) {
  return (
    <div role="img" aria-label="Microphone voice level" className="flex h-8 items-center justify-center gap-1">
      {Array.from({ length: 13 }, (_, index) => {
        const distance = Math.abs(index - 6) / 6;
        const height = 5 + Math.round(level * (1 - distance * 0.55) * (index % 3 + 2));
        return <span key={index} aria-hidden className="w-1 rounded-full bg-coral" style={{ height }} />;
      })}
    </div>
  );
}

export function ConversationPanel({
  id,
  secret,
  language,
  medicines,
}: {
  id: string;
  secret: string;
  language: Language;
  medicines?: Medicine[];
}) {
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [composerText, setComposerText] = useState("");
  const [composerKey, setComposerKey] = useState(0);
  const [recording, setRecording] = useState(false);
  const [level, setLevel] = useState(0);
  const [microphoneOff, setMicrophoneOff] = useState(false);
  const [insecureMic, setInsecureMic] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recordingRef = useRef<Recording | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const nextId = useRef(0);

  function ensureAudio(): HTMLAudioElement {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.setAttribute("playsinline", "");
      audioRef.current = audio;
    }
    return audioRef.current;
  }

  async function play(data: string) {
    const audio = ensureAudio();
    audio.pause();
    audio.src = `data:audio/wav;base64,${data}`;
    try {
      await audio.play();
    } catch {
      setError("Tap Play answer to hear it. You can still read the answer.");
    }
  }

  function stopRecording(discard: boolean) {
    const active = recordingRef.current;
    if (!active) return;
    active.cancelled = discard;
    if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current);
    stopTimerRef.current = null;
    if (active.recorder.state !== "inactive") active.recorder.stop();
  }

  async function transcribe(blob: Blob) {
    if (!blob.size) {
      setError("I could not hear that. Please try again.");
      return;
    }
    setPending(true);
    setError(null);
    const mime = blob.type.startsWith("audio/") ? blob.type : "audio/webm";
    const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
    const normalizedBlob = blob.type === mime ? blob : new Blob([blob], { type: mime });
    const form = new FormData();
    form.set("id", id);
    form.set("audio", normalizedBlob, `question-audio.${ext}`);
    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "x-prescription-secret": secret },
        body: form,
      });
      const result = await response.json() as { transcript?: string; message?: string };
      if (!response.ok || !result.transcript) {
        setError(result.message ?? "Voice transcription is unavailable. You can type your question instead.");
        return;
      }
      setComposerText(result.transcript);
      setComposerKey((value) => value + 1);
    } catch {
      setError("Voice transcription is unavailable. You can type your question instead.");
    } finally {
      setPending(false);
    }
  }

  async function startRecording() {
    if (recordingRef.current) {
      stopRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setInsecureMic(typeof window !== "undefined" && !window.isSecureContext);
      setMicrophoneOff(true);
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = preferredAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const active: Recording = { recorder, stream, chunks: [], cancelled: false, context: null, frame: null };
      recordingRef.current = active;
      recorder.ondataavailable = (event) => {
        if (event.data.size) active.chunks.push(event.data);
      };
      recorder.onstop = () => {
        if (active.frame !== null) cancelAnimationFrame(active.frame);
        active.stream.getTracks().forEach((track) => track.stop());
        void active.context?.close();
        if (recordingRef.current === active) recordingRef.current = null;
        setRecording(false);
        setLevel(0);
        const type = recorder.mimeType || mimeType || "audio/webm";
        if (!active.cancelled) void transcribe(new Blob(active.chunks, { type }));
      };
      recorder.start(250);
      setRecording(true);
      try {
        const context = new AudioContext();
        active.context = context;
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const measure = () => {
          analyser.getByteTimeDomainData(samples);
          let square = 0;
          for (const sample of samples) {
            const value = (sample - 128) / 128;
            square += value * value;
          }
          setLevel(Math.min(1, Math.sqrt(square / samples.length) * 5));
          active.frame = requestAnimationFrame(measure);
        };
        measure();
      } catch {
        // Recording still works if the browser cannot expose a live level meter.
      }
      stopTimerRef.current = window.setTimeout(() => stopRecording(false), 28_000);
    } catch {
      setMicrophoneOff(true);
    }
  }

  async function sendQuestion(question: string) {
    const text = question.trim();
    if (!text || pending) return;
    // Prime the audio element inside the user's tap/submit gesture for Android/iOS autoplay.
    ensureAudio();
    setError(null);
    setComposerText("");
    const patientMessage: ConversationMessage = { id: ++nextId.current, from: "patient", text, language };
    setMessages((current) => [...current, patientMessage]);
    setPending(true);
    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json", "x-prescription-secret": secret },
        body: JSON.stringify({
          id,
          question: text,
          ...(medicines ? { language, medicines } : {}),
        }),
      });
      const result = await response.json() as AskResponse & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "ask_unavailable");
      const assistantMessage: ConversationMessage = {
        id: ++nextId.current, from: "nuskha", text: result.text, language: result.language,
        kind: result.kind, sources: result.sources, audio: result.audio,
      };
      setMessages((current) => [...current, assistantMessage]);
      if (result.audio) void play(result.audio);
      else setError("Speech is unavailable right now. You can still read the answer.");
    } catch {
      setError("I could not answer just now. Please try again.");
    } finally {
      setPending(false);
    }
  }

  useEffect(() => () => {
    if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current);
    const active = recordingRef.current;
    if (active) {
      active.cancelled = true;
      if (active.recorder.state !== "inactive") active.recorder.stop();
      active.stream.getTracks().forEach((track) => track.stop());
    }
  }, []);

  return (
    <section
      aria-label="Prescription questions"
      className="sticky bottom-12 z-10 mt-5 flex max-h-[55dvh] flex-col gap-3 overflow-y-auto rounded-2xl border border-hairline bg-card/95 p-4 shadow-sm backdrop-blur-sm"
    >
      <h2 className="text-medicine">Ask about this prescription</h2>
      {messages.length > 0 && (
        <div className="flex flex-col gap-3" aria-live="polite">
          {messages.map((item) => (
            <div key={item.id} className="flex flex-col gap-1.5">
              <Message from={item.from} text={item.text} lang={item.language} />
              {item.from === "nuskha" && item.sources?.map((source, index) => (
                <div key={`${item.id}-${index}`} className="ml-2 rounded-xl bg-page p-3 text-label">
                  <p className="font-semibold">{source.medicine}</p>
                  <p className="mt-1">{source.originalLine}</p>
                </div>
              ))}
              {item.from === "nuskha" && item.audio && (
                <Button variant="text" className="self-start" onClick={() => void play(item.audio!)}>Play answer</Button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="sticky bottom-14 z-10 -mx-4 flex flex-col gap-2 rounded-b-2xl border-t border-hairline bg-card/95 px-4 pt-3 pb-1 backdrop-blur-sm">
        {recording && (
          <div className="rounded-xl bg-page p-3" aria-live="polite">
            <p className="text-label">Recording. Tap the mic to send, or cancel. It stops and sends at 28 seconds.</p>
            <VoiceLevel level={level} />
            <div className="flex gap-2">
              <Button onClick={() => stopRecording(false)}>Stop and send</Button>
              <Button variant="white" onClick={() => stopRecording(true)}>Cancel recording</Button>
            </div>
          </div>
        )}
        <MessageBox
          key={composerKey}
          initialText={composerText}
          disabled={pending || recording}
          onSend={(text) => void sendQuestion(text)}
          onAdd={() => setError("Please use the prescription scan to add a document.")}
          onMic={() => void startRecording()}
        />
        {pending && <p aria-live="polite" className="text-label text-ink-secondary">Working…</p>}
        {error && <p role="status" className="text-label text-ink-secondary">{error}</p>}
        {microphoneOff && (
          <div role="alertdialog" aria-label="Microphone is off" className="rounded-xl border border-hairline bg-page p-3">
            <p>
              {insecureMic
                ? "Microphone requires a secure HTTPS connection (or localhost). You can still type and send your question."
                : "Microphone is off. You can still type and send your question."}
            </p>
            <Button variant="text" className="mt-2" onClick={() => setMicrophoneOff(false)}>Close</Button>
          </div>
        )}
      </div>
    </section>
  );
}
