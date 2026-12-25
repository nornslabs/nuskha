// A small copy of each prescription's photo, kept on the device so it always
// shows in conversations until the patient explicitly deletes it (R7.2, R8.3).
// It is only ever shown: nothing sends it anywhere. Nothing here rejects: with
// a full or unavailable store there is simply no copy, and a delete that fails
// is logged and tried again.
import { deviceStore } from "./idb";

/** Kept photo record on the device. */
export type KeptPhoto = { keptAt: number; image: Blob | null };

const transact = deviceStore("nuskha-photos", "photos");
const listeners = new Set<() => void>();

/** Told when a copy is written or removed. Returns how to stop being told. */
export function onPhotoChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const changed = () => listeners.forEach((listener) => listener());

/** Deletes that did not go through, to be tried again. `ALL` stands for every copy. */
const UNDELETED_KEY = "nuskha:photo-deletes:v1";
const ALL = "*";

function undeleted(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem(UNDELETED_KEY) ?? "[]") as string[];
  } catch (error) {
    console.warn("Photo deletes to retry not read:", error);
    return [];
  }
}

function noteUndeleted(ids: string[]) {
  try {
    window.localStorage.setItem(UNDELETED_KEY, JSON.stringify([...new Set(ids)]));
  } catch (error) {
    console.error("Photo delete to retry not noted:", error);
  }
}

const remove = (id: string) => transact("readwrite", (store) => (id === ALL ? store.clear() : store.delete(id)));

async function retryDeletes(): Promise<void> {
  for (const id of undeleted()) {
    try {
      await remove(id);
      noteUndeleted(undeleted().filter((other) => other !== id));
      changed();
    } catch (error) {
      console.error("Photo copy still not deleted:", id, error);
    }
  }
}

/** Reads the kept copy for a prescription from device storage. */
export async function readPhoto(id: string): Promise<KeptPhoto | null> {
  // Deleted as far as the patient is concerned, even while it is still there.
  if (undeleted().some((other) => other === id || other === ALL)) return null;
  try {
    return (await transact<KeptPhoto | undefined>("readonly", (store) => store.get(id))) ?? null;
  } catch (error) {
    console.warn("Photo copy not read:", id, error);
    return null;
  }
}

/** `wanted` is asked at the last moment, so that a photo is not written back after a delete. */
export async function writePhoto(id: string, photo: KeptPhoto, wanted: () => boolean): Promise<void> {
  // First, so that an old delete does not take the new copy with it.
  await retryDeletes();
  try {
    await transact("readwrite", (store) => (wanted() ? store.put(photo, id) : null));
    changed();
  } catch (error) {
    // Not kept. The prescription is saved all the same.
    console.warn("Photo copy not kept:", id, error);
  }
}

/** One prescription's copy, or all of them, with no trace left. */
export async function deletePhotos(id: string = ALL): Promise<void> {
  try {
    await remove(id);
    changed();
  } catch (error) {
    console.error("Photo copy not deleted, to be tried again:", id, error);
    noteUndeleted([...undeleted(), id]);
  }
}

/** Retries any pending explicit deletions; never auto-removes conversation photos. */
export async function removeDuePhotos(): Promise<void> {
  await retryDeletes();
}
