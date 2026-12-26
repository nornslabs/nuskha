"use client";

import { useSyncExternalStore } from "react";

/**
 * One setting kept in memory and hydrated from server prefs.
 * Every reader sees a change at once.
 */
export function persisted<Value extends string>(
  values: readonly Value[],
  options?: { onSave?: (value: Value) => void },
) {
  const listeners = new Set<() => void>();
  let current: Value | null = null;

  function read(): Value | null {
    return current;
  }

  function subscribe(onChange: () => void) {
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }

  function hydrate(value: string | null | undefined) {
    const matched = values.find((v) => v === value) ?? null;
    if (matched === current) return;
    current = matched;
    listeners.forEach((listener) => listener());
  }

  function save(value: Value) {
    current = value;
    options?.onSave?.(value);
    listeners.forEach((listener) => listener());
  }

  const useStored = () => useSyncExternalStore(subscribe, read, () => undefined);

  return { read, save, hydrate, useStored };
}
