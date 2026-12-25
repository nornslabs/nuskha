"use client";

import { useCallback, useEffect, useRef } from "react";
import { classNames } from "@/lib/design/class-names";
import type { Painter } from "@/lib/design/dots/dot-canvas";
import { useDotCanvas } from "@/lib/design/dots/use-dot-canvas";
import { paintVoiceWave, WAVE_GRID } from "@/lib/design/dots/voice-wave";

export type VoiceWaveProps = {
  /** What the picture shows, read out by screen readers. */
  label: string;
  /** How loud the voice it follows is, 0 to 1. Without one it moves by itself. */
  level?: number;
  className?: string;
};

/** The dotted voice wave, white: put it on the haze or another coral background. */
export function VoiceWave({ label, level, className }: VoiceWaveProps) {
  // Read while painting, so a new level does not restart the drawing.
  const heard = useRef(level);
  useEffect(() => {
    heard.current = level;
  }, [level]);
  const createPainter = useCallback(
    (): Painter => ({ context, time, still, colour }) =>
      paintVoiceWave(context, still ? 0 : time, colour("card"), still ? undefined : heard.current),
    [],
  );
  const canvas = useDotCanvas(WAVE_GRID, createPainter);
  return <canvas ref={canvas} role="img" aria-label={label} className={classNames("block aspect-17/19 w-full", className)} />;
}
