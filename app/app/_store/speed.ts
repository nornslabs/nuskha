"use client";

import { persisted } from "./persisted";

export const SPEEDS = ["slow", "normal", "fast"] as const;
export type Speed = (typeof SPEEDS)[number];

/** The `pace` each speed asks `/speech` for. */
export const PACES: Record<Speed, number> = { slow: 0.75, normal: 1, fast: 1.25 };

// The number is stored, under the key the first speed control used.
const store = persisted("nuskha.speech.pace", SPEEDS.map((speed) => String(PACES[speed])));

export const saveSpeed = (speed: Speed) => store.save(String(PACES[speed]));

export function useSpeed(): Speed {
  const stored = store.useStored();
  return SPEEDS.find((speed) => String(PACES[speed]) === stored) ?? "normal";
}
