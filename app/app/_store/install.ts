"use client";

// What this browser can do about installing the app, and the patient's "Not now".
import { useSyncExternalStore } from "react";

/** Chrome's offer to install, held back until the patient asks for it. */
type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type Install = {
  /** Open as the installed app, or installed just now. */
  installed: boolean;
  /** An iPhone or iPad, which has no prompt and installs from the Share menu. */
  ios: boolean;
  canPrompt: boolean;
};

const SNOOZE_KEY = "nuskha.install.snoozed.v1";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
let held: InstallPrompt | null = null;
let justInstalled = false;
/** Kept when the phone refuses storage, so "Not now" still lasts for this visit. */
let unsaved: number | null = null;

const emit = () => listeners.forEach((listener) => listener());

// The browser may offer before the app is drawn, so this listens from the start.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    held = event as InstallPrompt;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    held = null;
    justInstalled = true;
    emit();
  });
}

const isInstalled = () =>
  justInstalled ||
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

// An iPad says it is a Mac, but a Mac has no touch screen.
const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** False on the server, where there is no browser to ask. */
const useBrowser = (read: () => boolean) => useSyncExternalStore(subscribe, read, () => false);

export function useInstall(): Install {
  return {
    installed: useBrowser(isInstalled),
    ios: useBrowser(isIos),
    canPrompt: useBrowser(() => held !== null),
  };
}

/** Whether "Not now" was said in the last 30 days. */
export function installSnoozed(): boolean {
  let timestamp = unsaved;
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(SNOOZE_KEY);
      if (stored !== null) {
        const parsed = Number(stored);
        if (Number.isFinite(parsed)) timestamp = parsed;
      }
    } catch {
      // Storage blocked (private mode / strict settings); fall back to in-memory timestamp.
    }
  }
  return timestamp !== null && Date.now() - timestamp < SNOOZE_MS;
}

export function snoozeInstall() {
  const now = Date.now();
  unsaved = now;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SNOOZE_KEY, String(now));
    } catch {
      // Keep the in-memory snooze for this visit.
    }
  }
}

/** Opens the browser's own prompt. Saying no there counts as "Not now". */
export async function promptInstall(): Promise<void> {
  const prompt = held;
  if (!prompt) return;
  // A prompt can be opened only once.
  held = null;
  emit();
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  if (outcome === "dismissed") snoozeInstall();
}
