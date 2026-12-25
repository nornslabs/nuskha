"use client";

// The app's one audio player. It is shared, so that only one clip plays at a
// time whichever screen, sheet or chat turn asked for it.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export type Clip = {
  key: string;
  /** The audio. Null when `wanted` turned false while it was on its way. */
  load: (wanted: () => boolean) => Promise<Blob | null>;
  /** For audio that was not already spoken at the chosen speed. */
  rate?: number;
};

export type Playback = {
  /** The clip being loaded or played, or the one that failed. */
  key: string | null;
  status: "idle" | "loading" | "playing" | "failed";
};

const IDLE: Playback = { key: null, status: "idle" };
const listeners = new Set<() => void>();
let playback = IDLE;
// Goes up on every play and stop, so whatever was running gives way.
let sequence = 0;
// The clips still to play, the current one first. A retry starts from here.
let queue: readonly Clip[] = [];
// Who asked for the current clips, so that only its leaving stops them.
let owner: object | null = null;
let silence: (() => void) | null = null;

function show(next: Playback) {
  playback = next;
  listeners.forEach((listener) => listener());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function interrupt() {
  sequence += 1;
  silence?.();
  silence = null;
}

function stop() {
  interrupt();
  show(IDLE);
}

// One element for every clip: Android refuses a new one that no tap started.
let element: HTMLAudioElement | null = null;

function audioElement(): HTMLAudioElement {
  if (!element) {
    element = new Audio();
    element.setAttribute("playsinline", "");
  }
  return element;
}

/** Resolves when the clip has ended or been interrupted. */
async function sound(blob: Blob, rate = 1) {
  const url = URL.createObjectURL(blob);
  const audio = audioElement();
  audio.src = url;
  audio.playbackRate = rate;
  // The element outlives the clip, so its listeners are taken off again.
  const listening = new AbortController();
  const heard = { once: true, signal: listening.signal };
  try {
    await new Promise<void>((resolve, reject) => {
      silence = () => {
        audio.pause();
        resolve();
      };
      audio.addEventListener("ended", () => resolve(), heard);
      audio.addEventListener("error", () => reject(new Error("audio_failed")), heard);
      audio.play().catch(reject);
    });
  } finally {
    listening.abort();
    URL.revokeObjectURL(url);
  }
}

type PreloadResult =
  | { ok: true; blob: Blob | null }
  | { ok: false; error: unknown };

function preload(clip: Clip | undefined, wanted: () => boolean): Promise<PreloadResult> | null {
  if (!clip) return null;
  return clip.load(wanted).then(
    (blob) => ({ ok: true, blob }),
    (error: unknown) => ({ ok: false, error }),
  );
}

async function run(clips: readonly Clip[]) {
  interrupt();
  const mine = sequence;
  const wanted = () => sequence === mine;
  // Preload the next clip while the current one plays to eliminate multi-second TTS pauses.
  let pending = preload(clips[0], wanted);

  for (const [index, clip] of clips.entries()) {
    queue = clips.slice(index);
    show({ key: clip.key, status: "loading" });
    try {
      const current = pending ?? preload(clip, wanted)!;
      pending = preload(clips[index + 1], wanted);
      const outcome = await current;
      if (!outcome.ok) throw outcome.error;
      const blob = outcome.blob;
      if (!blob || !wanted()) return;
      show({ key: clip.key, status: "playing" });
      await sound(blob, clip.rate);
    } catch {
      // The screen offers a retry; the text it shows stays (R3.6).
      if (wanted()) show({ key: clip.key, status: "failed" });
      return;
    }
    if (!wanted()) return;
  }
  show(IDLE);
}

/**
 * Plays clips in turn. Starting anything stops what was playing, and leaving the
 * caller stops what it started.
 */
export function useClipPlayer() {
  const current = useSyncExternalStore(subscribe, () => playback, () => IDLE);
  const [me] = useState(() => ({}));

  useEffect(
    () => () => {
      if (owner === me) stop();
    },
    [me],
  );

  const play = useCallback(
    (clips: readonly Clip[]) => {
      owner = me;
      void run(clips);
    },
    [me],
  );
  const retry = useCallback(() => play(queue), [play]);

  return { ...current, play, retry, stop };
}
