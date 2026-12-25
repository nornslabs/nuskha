import { useEffect, useRef, useState } from "react";

const MAX_RECORDING_MS = 28_000;

type Recording = {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: BlobPart[];
  cancelled: boolean;
  context: AudioContext | null;
  frame: number | null;
};

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
/** Data is gathered as it is recorded: some phones give nothing at the end otherwise. */
const TIMESLICE_MS = 250;

function preferredMimeType(): string | undefined {
  if (typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

/** Follows how loud the microphone is, where the browser can tell. */
function meter(active: Recording, onLevel: (level: number) => void) {
  try {
    const context = new AudioContext();
    active.context = context;
    // Made after the permission prompt, a phone may hold it back.
    void context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    context.createMediaStreamSource(active.stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const measure = () => {
      analyser.getByteTimeDomainData(samples);
      const square = samples.reduce((sum, sample) => sum + ((sample - 128) / 128) ** 2, 0);
      onLevel(Math.min(1, Math.sqrt(square / samples.length) * 5));
      active.frame = requestAnimationFrame(measure);
    };
    measure();
  } catch {
    // Recording still works without a live level meter.
  }
}

type RecorderEvents = {
  onRecorded: (audio: Blob) => void;
  /** No microphone, or no permission to use it. */
  onUnavailable: () => void;
};

/** One recording at a time. It stops by itself, and leaving the screen discards it. */
export function useRecorder({ onRecorded, onUnavailable }: RecorderEvents) {
  const [recording, setRecording] = useState(false);
  const [level, setLevel] = useState(0);
  const activeRef = useRef<Recording | null>(null);
  const timerRef = useRef<number | null>(null);
  // Goes up on leaving, so a microphone granted afterwards is let go.
  const visitRef = useRef(0);

  function stop(discard: boolean) {
    const active = activeRef.current;
    if (!active) return;
    active.cancelled = discard;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (active.recorder.state !== "inactive") active.recorder.stop();
  }

  function record(stream: MediaStream) {
    const mimeType = preferredMimeType();
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const active: Recording = { recorder, stream, chunks: [], cancelled: false, context: null, frame: null };
    activeRef.current = active;
    recorder.ondataavailable = (event) => {
      if (event.data.size) active.chunks.push(event.data);
    };
    recorder.onstop = () => {
      if (active.frame !== null) cancelAnimationFrame(active.frame);
      active.stream.getTracks().forEach((track) => track.stop());
      void active.context?.close();
      if (activeRef.current === active) activeRef.current = null;
      setRecording(false);
      setLevel(0);
      if (!active.cancelled) onRecorded(new Blob(active.chunks, { type: recorder.mimeType || mimeType || "audio/webm" }));
    };
    recorder.start(TIMESLICE_MS);
    setRecording(true);
    meter(active, setLevel);
    timerRef.current = window.setTimeout(() => stop(false), MAX_RECORDING_MS);
  }

  async function toggle() {
    if (activeRef.current) return stop(false);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return onUnavailable();
    const visit = visitRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The screen was left while the phone was asking for permission.
      if (visitRef.current !== visit) return stream.getTracks().forEach((track) => track.stop());
      record(stream);
    } catch {
      if (visitRef.current === visit) onUnavailable();
    }
  }

  useEffect(() => {
    return () => {
      visitRef.current += 1;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      const active = activeRef.current;
      if (!active) return;
      active.cancelled = true;
      if (active.recorder.state !== "inactive") active.recorder.stop();
      active.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return { recording, level, toggle, stop };
}
