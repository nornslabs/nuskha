"use client";

// In-memory store hydrated once from the server layout/page (zero extra GET calls on mount).
import { useSyncExternalStore } from "react";

export type PhoneStatus = {
  patientPhoneMasked: string | null;
  familyPhoneMasked: string | null;
  hasPatientPhone: boolean;
  hasFamilyPhone: boolean;
  onboarded: boolean;
};

const EMPTY: PhoneStatus = {
  patientPhoneMasked: null,
  familyPhoneMasked: null,
  hasPatientPhone: false,
  hasFamilyPhone: false,
  onboarded: true,
};

let current: PhoneStatus | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function hydratePhoneStatus(status: PhoneStatus | null | undefined) {
  if (status === undefined) return;
  current = status;
  emit();
}

export function setPhoneStatus(status: PhoneStatus) {
  current = status;
  emit();
}

export function usePhoneStatus(): PhoneStatus {
  return useSyncExternalStore(subscribe, () => current ?? EMPTY, () => EMPTY);
}

export function usePhoneStatusLoaded(): boolean {
  return useSyncExternalStore(subscribe, () => current !== null, () => false);
}
