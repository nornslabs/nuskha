"use client";

import { useSyncExternalStore } from "react";

// Which saved prescriptions the patient has deleted. The saved ones are still
// sample data (real saving is phase 7), so this lasts for the visit only, and a
// new one starts with the samples again.

const KEY = "nuskha.deleted-prescriptions.v1";
/** Stands for every prescription. */
const ALL = "*";

const listeners = new Set<() => void>();
// Kept when the phone refuses storage.
let unsaved = "[]";

function read(): string {
  try {
    return window.sessionStorage.getItem(KEY) ?? unsaved;
  } catch {
    return unsaved;
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function parse(value: string): readonly string[] {
  try {
    const ids: unknown = JSON.parse(value);
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function add(id: string) {
  unsaved = JSON.stringify([...parse(read()), id]);
  try {
    window.sessionStorage.setItem(KEY, unsaved);
  } catch {
    // Private browsing: `unsaved` holds it.
  }
  listeners.forEach((listener) => listener());
}

export const deleteSaved = (id: string) => add(id);
export const deleteAllSaved = () => add(ALL);

/** The saved prescriptions that have not been deleted. */
export function useNotDeleted<Saved extends { id: string }>(saved: readonly Saved[]): readonly Saved[] {
  const deleted = parse(useSyncExternalStore(subscribe, read, () => "[]"));
  return deleted.includes(ALL) ? [] : saved.filter(({ id }) => !deleted.includes(id));
}
