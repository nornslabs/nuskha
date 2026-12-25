"use client";

import { classNames } from "@/lib/design/class-names";
import type { Painter } from "@/lib/design/dots/dot-canvas";
import { useDotCanvas } from "@/lib/design/dots/use-dot-canvas";
import { paintVoiceWave, WAVE_GRID } from "@/lib/design/dots/voice-wave";

const createPainter = (): Painter => ({ context, time, still, colour }) =>
  paintVoiceWave(context, still ? 0 : time, colour("card"));

export type VoiceWaveProps = {
  /** What the picture shows, read out by screen readers. */
  label: string;
  className?: string;
};

/** The dotted voice wave, white: put it on the haze or another coral background. */
export function VoiceWave({ label, className }: VoiceWaveProps) {
  const canvas = useDotCanvas(WAVE_GRID, createPainter);
  return <canvas ref={canvas} role="img" aria-label={label} className={classNames("block aspect-17/19 w-full", className)} />;
}
