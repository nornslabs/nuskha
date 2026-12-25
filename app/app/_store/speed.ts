"use client";

import { getPrefsSnapshot, updatePrefs, usePrefsSnapshot } from "./prefs";

export const SPEEDS = ["slow", "normal", "fast"] as const;
export type Speed = (typeof SPEEDS)[number];

/** The `pace` each speed asks `/speech` for. */
export const PACES: Record<Speed, number> = { slow: 0.75, normal: 1, fast: 1.25 };

export const saveSpeed = (speed: Speed) => updatePrefs({ speed });

/** The speed now, for work outside rendering. */
export const savedSpeed = (): Speed => getPrefsSnapshot().prefs.speed;

export function useSpeed(): Speed {
  return usePrefsSnapshot().prefs.speed;
}
