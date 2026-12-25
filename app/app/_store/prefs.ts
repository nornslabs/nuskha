"use client";

import { useSyncExternalStore } from "react";
import type { UserPrefs } from "@/lib/services/types";

type PrefsSnapshot = {
  loaded: boolean;
  hasSavedPrefs: boolean;
  prefs: UserPrefs;
};

const DEFAULT_PREFS: UserPrefs = {
  language: "en-IN",
  answerMode: "voice",
  speed: "normal",
  textSize: "medium",
};

const listeners = new Set<() => void>();
let snapshot: PrefsSnapshot = {
  loaded: false,
  hasSavedPrefs: false,
  prefs: DEFAULT_PREFS,
};
let loadPromise: Promise<void> | null = null;

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** Ensures preferences are loaded once from the server session (`GET /api/prefs`). */
export function ensurePrefsLoaded(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (snapshot.loaded) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = fetch("/api/prefs", { cache: "no-store", credentials: "same-origin" })
    .then(async (res) => {
      if (!res.ok) throw new Error("prefs_unavailable");
      const data = (await res.json()) as { prefs?: Partial<UserPrefs>; hasSavedPrefs?: boolean };
      snapshot = {
        loaded: true,
        hasSavedPrefs: Boolean(data.hasSavedPrefs),
        prefs: {
          language: data.prefs?.language ?? snapshot.prefs.language,
          answerMode: data.prefs?.answerMode ?? snapshot.prefs.answerMode,
          speed: data.prefs?.speed ?? snapshot.prefs.speed,
          textSize: data.prefs?.textSize ?? snapshot.prefs.textSize,
        },
      };
    })
    .catch(() => {
      snapshot = { ...snapshot, loaded: true };
    })
    .finally(() => {
      loadPromise = null;
      emit();
    });
  return loadPromise;
}

/** Hydrates in-memory preferences from an API response such as `GET /api/conversations/:id`. */
export function hydratePrefs(prefs: Partial<UserPrefs> | undefined, hasSavedPrefs = true) {
  if (!prefs) return;
  snapshot = {
    loaded: true,
    hasSavedPrefs,
    prefs: {
      language: prefs.language ?? snapshot.prefs.language,
      answerMode: prefs.answerMode ?? snapshot.prefs.answerMode,
      speed: prefs.speed ?? snapshot.prefs.speed,
      textSize: prefs.textSize ?? snapshot.prefs.textSize,
    },
  };
  emit();
}

/** Updates preferences in memory immediately and persists them to `user_prefs` on the server. */
export function updatePrefs(patch: Partial<UserPrefs>) {
  snapshot = {
    loaded: true,
    hasSavedPrefs: true,
    prefs: { ...snapshot.prefs, ...patch },
  };
  emit();
  if (typeof window === "undefined") return;
  void fetch("/api/prefs", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(patch),
  }).catch(() => {
    // Keep the in-memory preference for the current visit if offline.
  });
}

export const getPrefsSnapshot = (): PrefsSnapshot => snapshot;

const SERVER_SNAPSHOT: PrefsSnapshot = {
  loaded: false,
  hasSavedPrefs: false,
  prefs: DEFAULT_PREFS,
};

const getServerSnapshot = (): PrefsSnapshot => SERVER_SNAPSHOT;

export function usePrefsSnapshot(): PrefsSnapshot {
  return useSyncExternalStore(
    subscribe,
    getPrefsSnapshot,
    getServerSnapshot,
  );
}
