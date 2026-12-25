// The offer to install, made once a prescription has been finished (R8.13).
import { useEffect, useSyncExternalStore } from "react";
import { installSnoozed, snoozeInstall, useInstall } from "../_store/install";

/** Due until made. Made, it stays for this visit until answered. */
let offer: "due" | "made" | "answered" = "due";
const listeners = new Set<() => void>();

function setOffer(next: typeof offer) {
  offer = next;
  listeners.forEach((listener) => listener());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
}

/** Opened or declined: it is not shown again. */
export const answerInstallOffer = () => setOffer("answered");

/** Whether to show the offer. `finished` says a prescription is behind the patient. */
export function useInstallOffer(finished: boolean): boolean {
  const { installed, ios, canPrompt } = useInstall();
  const state = useSyncExternalStore(subscribe, () => offer, () => "due" as const);
  // Only where it can be followed: a prompt to open, or the iPhone's steps.
  const possible = finished && !installed && (ios || canPrompt);

  useEffect(() => {
    if (!possible || state !== "due" || installSnoozed()) return;
    // Counted as made, so that a later visit within 30 days does not repeat it.
    snoozeInstall();
    setOffer("made");
  }, [possible, state]);

  return possible && state === "made";
}
