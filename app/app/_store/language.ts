"use client";

import type { Language } from "@/lib/records";
import { getPrefsSnapshot, updatePrefs, usePrefsSnapshot } from "./prefs";

export const saveLanguage = (language: Language) => updatePrefs({ language });

/** For reading outside rendering, such as when a request is made. */
export const savedLanguage = (): Language => getPrefsSnapshot().prefs.language;

/** The chosen language: null before the first choice, undefined until the server has been asked. */
export function useSavedLanguage(): Language | null | undefined {
  const state = usePrefsSnapshot();
  if (!state.loaded) return undefined;
  return state.hasSavedPrefs ? state.prefs.language : null;
}
