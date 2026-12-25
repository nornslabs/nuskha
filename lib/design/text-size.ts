"use client";

import { useSyncExternalStore } from "react";

export const TEXT_SIZES = ["small", "medium", "large"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

// The choice lives on <html data-text-size>, where app/globals.css reads it.
// The app saves it in app/app/_store/text-size.ts; this file only applies it.
function readTextSize(): TextSize {
  return TEXT_SIZES.find((size) => size === document.documentElement.dataset.textSize) ?? "medium";
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-text-size"] });
  return () => observer.disconnect();
}

export function setTextSize(size: TextSize) {
  document.documentElement.dataset.textSize = size;
}

export function useTextSize() {
  return [useSyncExternalStore(subscribe, readTextSize, (): TextSize => "medium"), setTextSize] as const;
}
