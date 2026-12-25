"use client";

import { useSyncExternalStore } from "react";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";

const KEY = "nuskha.language.v1";
const listeners = new Set<() => void>();
// Kept when the phone refuses storage, so the choice still lasts for this visit.
let unsaved: Language | null = null;

const isLanguage = (value: string | null): value is Language =>
  value !== null && Object.hasOwn(TEXT.app.languages, value);

function read(): Language | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return isLanguage(value) ? value : unsaved;
  } catch {
    return unsaved;
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function saveLanguage(language: Language) {
  unsaved = language;
  try {
    window.localStorage.setItem(KEY, language);
  } catch {
    // Private browsing: `unsaved` holds it.
  }
  listeners.forEach((listener) => listener());
}

/** The chosen language: null before the first choice, undefined until the phone has been asked. */
export function useSavedLanguage(): Language | null | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
