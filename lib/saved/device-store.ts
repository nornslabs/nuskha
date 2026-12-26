import type { Language, Medicine, Message } from "@/lib/records";

export type DeviceSavedPrescription = {
  id: string;
  secret: string;
  conversationId?: string | null;
  createdAt: string;
  person: string | null;
  language: Language;
  summary: string | null;
  safetyLine: string;
  medicines: Medicine[];
  clips: Record<string, string>;
  messages: Message[];
  /** The two warnings over a result (R3.1). Copies saved before these were kept have neither. */
  notSurePrescription?: boolean;
  partial?: boolean;
  /** The language was changed away from this copy's while it was open, so it is explained again (R3.17). */
  outdated?: boolean;
};

/** True for an outdated copy, until its own language is chosen again. Others stay readable as saved. */
export function needsExplaining(item: DeviceSavedPrescription, language: Language): boolean {
  return item.outdated === true && item.language !== language;
}

export type PendingServerDelete = {
  id: string;
  secret: string;
  queuedAt: string;
};

const SAVED_KEY = "nuskha:saved-prescriptions:v1";
const PENDING_DELETES_KEY = "nuskha:pending-deletes:v1";

const memoryStore = new Map<string, string>();
const fallbackStorage: Storage = {
  get length() {
    return memoryStore.size;
  },
  clear() {
    memoryStore.clear();
  },
  getItem(key: string) {
    return memoryStore.get(key) ?? null;
  },
  key(index: number) {
    return [...memoryStore.keys()][index] ?? null;
  },
  removeItem(key: string) {
    memoryStore.delete(key);
  },
  setItem(key: string, value: string) {
    memoryStore.set(key, value);
  },
};

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  return fallbackStorage;
}

function readJson<T>(storage: Storage | null, key: string, fallback: T): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(storage: Storage | null, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors so offline reading never crashes.
  }
}

const CHECKED_FIELDS: Array<keyof Medicine> = [
  "name",
  "genericName",
  "strength",
  "form",
  "dose",
  "frequency",
  "foodTiming",
  "days",
  "otherInstructions",
];

/** Counts medicine fields marked `check` or `missing` for the saved-list summary (R7.4). */
export function countDetailsToConfirm(medicines: Medicine[]): number {
  let count = 0;
  for (const medicine of medicines) {
    for (const key of CHECKED_FIELDS) {
      const field = medicine[key];
      if (field && typeof field === "object" && "state" in field && field.state !== "ok") {
        count += 1;
      }
    }
  }
  return count;
}

/** Lists device-saved prescriptions newest first (R7.1, R7.4). */
export function listSavedPrescriptions(storage?: Storage): DeviceSavedPrescription[] {
  const items = readJson<DeviceSavedPrescription[]>(getStorage(storage), SAVED_KEY, []);
  return [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/** Reads one saved prescription from device storage. */
export function getSavedPrescription(id: string, storage?: Storage): DeviceSavedPrescription | null {
  return listSavedPrescriptions(storage).find((item) => item.id === id) ?? null;
}

/** Saves or updates a prescription on the device without storing any photo (R7.1, R7.2). */
export function savePrescriptionOnDevice(
  entry: DeviceSavedPrescription,
  storage?: Storage,
): DeviceSavedPrescription[] {
  const store = getStorage(storage);
  const current = readJson<DeviceSavedPrescription[]>(store, SAVED_KEY, []).filter((item) => item.id !== entry.id);
  const next = [entry, ...current].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  writeJson(store, SAVED_KEY, next);
  return next;
}

/** Updates the user-chosen person label ("Mom", "Dad", "Me", or custom) on a saved prescription (R7.3). */
export function setSavedPerson(id: string, person: string | null, storage?: Storage): DeviceSavedPrescription | null {
  const store = getStorage(storage);
  const current = readJson<DeviceSavedPrescription[]>(store, SAVED_KEY, []);
  let updated: DeviceSavedPrescription | null = null;
  const next = current.map((item) => {
    if (item.id !== id) return item;
    updated = { ...item, person: person?.trim() || null };
    return updated;
  });
  if (updated) writeJson(store, SAVED_KEY, next);
  return updated;
}

/** Marks the open copy when another language is chosen. It is kept, for when that changes back. */
export function markSavedOutdated(id: string, storage?: Storage): DeviceSavedPrescription[] {
  const store = getStorage(storage);
  const next = listSavedPrescriptions(storage).map((item) => (item.id === id ? { ...item, outdated: true } : item));
  writeJson(store, SAVED_KEY, next);
  return next;
}

/** Removes one prescription from device storage (R7.21). */
export function removeSavedPrescription(id: string, storage?: Storage): void {
  const store = getStorage(storage);
  const next = readJson<DeviceSavedPrescription[]>(store, SAVED_KEY, []).filter((item) => item.id !== id);
  writeJson(store, SAVED_KEY, next);
}

/** Clears all saved prescriptions from device storage (R7.20). */
export function clearSavedPrescriptions(storage?: Storage): void {
  const store = getStorage(storage);
  writeJson(store, SAVED_KEY, []);
}

/** Queues a server-side deletion to run when the device reconnects (R7.22). */
export function queuePendingServerDelete(id: string, secret: string, storage?: Storage): void {
  const store = getStorage(storage);
  const current = readJson<PendingServerDelete[]>(store, PENDING_DELETES_KEY, []).filter((item) => item.id !== id);
  current.push({ id, secret, queuedAt: new Date().toISOString() });
  writeJson(store, PENDING_DELETES_KEY, current);
}

/** Returns queued server deletions waiting for connectivity (R7.22). */
export function listPendingServerDeletes(storage?: Storage): PendingServerDelete[] {
  return readJson<PendingServerDelete[]>(getStorage(storage), PENDING_DELETES_KEY, []);
}

/** Removes a queued server deletion after it succeeds. */
export function clearPendingServerDelete(id: string, storage?: Storage): void {
  const store = getStorage(storage);
  const next = readJson<PendingServerDelete[]>(store, PENDING_DELETES_KEY, []).filter((item) => item.id !== id);
  writeJson(store, PENDING_DELETES_KEY, next);
}
