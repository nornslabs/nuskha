"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** True while the page is hidden, when drawing loops should stop (R2.4). */
export function usePageHidden() {
  return useSyncExternalStore(subscribe, () => document.visibilityState === "hidden", () => false);
}
