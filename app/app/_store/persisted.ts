"use client";

import { useSyncExternalStore } from "react";

/**
 * In-memory setting store for a single browser visit (no browser storage).
 */
export function persisted<Value extends string>(_key: string, values: readonly Value[]) {
  const listeners = new Set<() => void>();
  let current: Value | null = null;

  function read(): Value | null {
    return current !== null && values.includes(current) ? current : null;
  }

  function subscribe(onChange: () => void) {
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }

  function save(value: Value) {
    current = value;
    listeners.forEach((listener) => listener());
  }

  const useStored = () => useSyncExternalStore(subscribe, read, () => undefined);

  return { read, save, useStored };
}
