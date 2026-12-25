"use client";

import { useSyncExternalStore } from "react";

/**
 * One setting kept on the phone: a string out of `values`, or null before the
 * first choice. Every reader sees a change at once, in this tab and in others.
 * `oldKey` is where an earlier version kept it: read until a new choice is saved.
 */
export function persisted<Value extends string>(key: string, values: readonly Value[], oldKey?: string) {
  const listeners = new Set<() => void>();
  // Kept when the phone refuses storage, so the choice still lasts for this visit.
  let unsaved: Value | null = null;

  function read(): Value | null {
    try {
      const stored = window.localStorage.getItem(key) ?? (oldKey ? window.localStorage.getItem(oldKey) : null);
      return values.find((value) => value === stored) ?? unsaved;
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

  function save(value: Value) {
    unsaved = value;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Private browsing: `unsaved` holds it.
    }
    listeners.forEach((listener) => listener());
  }

  /** Undefined until the phone has been asked. */
  const useStored = () => useSyncExternalStore(subscribe, read, () => undefined);

  return { read, save, useStored };
}
