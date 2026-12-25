"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import { classNames } from "@/lib/design/class-names";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";

type Clip = "summary" | "safety" | { kind: "medicine"; index: number };

type Props = {
  id: string;
  secret: string;
  summary: string;
  safetyLine: string;
  medicines: Medicine[];
  notSurePrescription: boolean;
  partial: boolean;
};

const PACE_KEY = "nuskha.speech.pace";

function cardLook(playing: boolean): string {
  return classNames("rounded-2xl border p-4", playing ? "border-coral bg-tint" : "border-hairline bg-card");
}

function label(field: Medicine["name"]): string {
  if (field.state === "missing" || !field.value) return TEXT.explanation.notClear;
  return field.state === "check" ? `${field.value} · ${TEXT.explanation.pleaseConfirm}` : field.value;
}

export default function ExplanationPlayer(props: Props) {
  const [pace, setPace] = useState(1);
  const [active, setActive] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const sequenceRef = useRef(0);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem(PACE_KEY));
    if (Number.isFinite(saved) && saved >= 0.5 && saved <= 2) startTransition(() => setPace(saved));
    return () => {
      sequenceRef.current += 1;
      cancelRef.current?.();
      audioRef.current?.pause();
    };
  }, []);

  function stopAudio() {
    sequenceRef.current += 1;
    cancelRef.current?.();
    cancelRef.current = null;
    audioRef.current?.pause();
    audioRef.current = null;
    setActive(null);
  }

  async function playClip(clip: Clip, key: string, sequence: number): Promise<void> {
    if (sequenceRef.current !== sequence) return;
    setActive(key);
    setFailed(null);
    let response: Response | null = null;
    for (let attempt = 0; attempt < 90; attempt += 1) {
      response = await fetch(`/api/scan/${props.id}/speech`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-prescription-secret": props.secret },
        body: JSON.stringify({ clip, pace }),
      });
      if (response.status !== 202) break;
      await new Promise((resolve) => window.setTimeout(resolve, 1_000));
      if (sequenceRef.current !== sequence) return;
    }
    if (!response?.ok) throw new Error("speech_unavailable");

    const blob = await response.blob();
    // Stopped or left while the audio was on its way.
    if (sequenceRef.current !== sequence) return;
    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    audio.setAttribute("playsinline", "");
    audio.playbackRate = 1;
    audioRef.current?.pause();
    audioRef.current = audio;
    let cancel: (() => void) | null = null;
    await new Promise<void>((resolve, reject) => {
      cancel = resolve;
      cancelRef.current = cancel;
      audio.addEventListener("ended", () => resolve(), { once: true });
      audio.addEventListener("error", () => reject(new Error("audio_failed")), { once: true });
      void audio.play().catch(reject);
    }).finally(() => {
      if (audioRef.current === audio) audioRef.current = null;
      if (cancel && cancelRef.current === cancel) cancelRef.current = null;
      URL.revokeObjectURL(objectUrl);
    });
  }

  async function playOne(clip: Clip, key: string) {
    const sequence = sequenceRef.current + 1;
    sequenceRef.current = sequence;
    cancelRef.current?.();
    audioRef.current?.pause();
    try {
      await playClip(clip, key, sequence);
      if (sequenceRef.current === sequence) setActive(null);
    } catch {
      if (sequenceRef.current === sequence) {
        setActive(null);
        setFailed(key);
      }
    }
  }

  async function playAll() {
    const sequence = sequenceRef.current + 1;
    sequenceRef.current = sequence;
    cancelRef.current?.();
    audioRef.current?.pause();
    const clips: Array<[Clip, string]> = [
      ["summary", "summary"],
      ...props.medicines.map((_, index): [Clip, string] => [{ kind: "medicine", index }, `medicine-${index}`]),
      ["safety", "safety"],
    ];
    for (const [clip, key] of clips) {
      try {
        await playClip(clip, key, sequence);
      } catch {
        if (sequenceRef.current === sequence) {
          setActive(null);
          setFailed(key);
        }
        return;
      }
    }
    if (sequenceRef.current === sequence) setActive(null);
  }

  function changePace(value: number) {
    setPace(value);
    window.localStorage.setItem(PACE_KEY, String(value));
  }

  return (
    <section className="flex flex-col gap-4" aria-label={TEXT.explanation.prescriptionExplanation}>
      {props.notSurePrescription && (
        <p role="status" className="rounded-2xl border border-warning bg-card p-3 text-warning">
          {TEXT.scan.notSureBanner}
        </p>
      )}
      {props.partial && (
        <p role="status" className="rounded-2xl border border-warning bg-card p-3 text-warning">
          {TEXT.scan.partialRead}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void playAll()}>{TEXT.explanation.playAll}</Button>
        {active && (
          <Button variant="white" onClick={stopAudio}>{TEXT.explanation.stop}</Button>
        )}
        <label className="flex items-center gap-2 text-sm">
          {TEXT.explanation.speakingSpeed}
          <select aria-label={TEXT.explanation.speedLabel} value={pace} onChange={(event) => changePace(Number(event.target.value))} className="rounded-lg border border-hairline bg-card px-2 py-2 text-base">
            <option value={0.75}>{TEXT.explanation.slow}</option>
            <option value={1}>{TEXT.explanation.normal}</option>
            <option value={1.25}>{TEXT.explanation.fast}</option>
          </select>
        </label>
      </div>

      <article className={cardLook(active === "summary")}>
        <h2 className="font-semibold">{TEXT.explanation.summary}</h2>
        <p className="mt-2">{props.summary}</p>
        <ClipButton label={TEXT.explanation.playSummary} active={active === "summary"} failed={failed === "summary"} onClick={() => void playOne("summary", "summary")} />
      </article>

      {props.medicines.map((medicine, index) => {
        const key = `medicine-${index}`;
        return (
          <article key={`${medicine.name.value ?? "medicine"}-${index}`} className={cardLook(active === key)}>
            <h2 className="text-lg font-semibold">{label(medicine.name)}</h2>
            {medicine.strength.value && <p>{medicine.strength.value}{medicine.strength.state === "check" ? ` · ${TEXT.explanation.pleaseConfirm}` : ""}</p>}
            <p className="mt-3">{medicine.spokenSentence ?? TEXT.explanation.notReady}</p>
            <ClipButton label={TEXT.explanation.playMedicine(medicine.name.value, index)} active={active === key} failed={failed === key} onClick={() => void playOne({ kind: "medicine", index }, key)} />
          </article>
        );
      })}

      <article className={cardLook(active === "safety")}>
        <h2 className="font-semibold">{TEXT.explanation.safety}</h2>
        <p className="mt-2">{props.safetyLine}</p>
        <ClipButton label={TEXT.explanation.playSafety} active={active === "safety"} failed={failed === "safety"} onClick={() => void playOne("safety", "safety")} />
      </article>
    </section>
  );
}

function ClipButton(props: { label: string; active: boolean; failed: boolean; onClick: () => void }) {
  return (
    <div className="mt-3 flex items-center gap-3">
      <Button variant="white" aria-pressed={props.active} onClick={props.onClick}>
        {props.failed ? TEXT.explanation.retryAudio : props.active ? TEXT.explanation.playing : props.label}
      </Button>
      {props.failed && <span role="status">{TEXT.explanation.audioFailed}</span>}
    </div>
  );
}
