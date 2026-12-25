// A small copy of each prescription's photo, kept on the device for at most 24
// hours (R7.2, R8.3). It is only ever shown: nothing sends it anywhere. Nothing
// here rejects: with a full or unavailable store there is simply no copy.
import { deviceStore } from "./idb";

const KEPT_FOR_MS = 24 * 60 * 60 * 1000;

/** `image` is null once removed for age, so that the panel can say why it is gone. */
export type KeptPhoto = { keptAt: number; image: Blob | null };

const transact = deviceStore("nuskha-photos", "photos");
const listeners = new Set<() => void>();

/** Told when a copy is written or removed. Returns how to stop being told. */
export function onPhotoChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const changed = () => listeners.forEach((listener) => listener());

const isDue = ({ keptAt, image }: KeptPhoto) => image !== null && Date.now() - keptAt >= KEPT_FOR_MS;

/** A copy that is due is never handed out, even before it has been removed. */
export async function readPhoto(id: string): Promise<KeptPhoto | null> {
  try {
    const kept = (await transact<KeptPhoto | undefined>("readonly", (store) => store.get(id))) ?? null;
    return kept && isDue(kept) ? { ...kept, image: null } : kept;
  } catch {
    return null;
  }
}

/** `wanted` is asked at the last moment, so that a photo is not written back after a delete. */
export async function writePhoto(id: string, photo: KeptPhoto, wanted: () => boolean): Promise<void> {
  try {
    await transact("readwrite", (store) => (wanted() ? store.put(photo, id) : null));
    changed();
  } catch {
    // Not kept. The prescription is saved all the same.
  }
}

/** One prescription's copy, or all of them, with no trace left. */
export async function deletePhotos(id?: string): Promise<void> {
  try {
    await transact("readwrite", (store) => (id === undefined ? store.clear() : store.delete(id)));
    changed();
  } catch {
    // The store cannot be opened, so it holds nothing that can be removed.
  }
}

/** Goes through the copies that are due, in one transaction. */
async function onDue(remove: (cursor: IDBCursorWithValue) => void): Promise<boolean> {
  let found = false;
  await transact("readwrite", (store) => {
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (isDue(cursor.value as KeptPhoto)) {
        found = true;
        remove(cursor);
      }
      cursor.continue();
    };
    return null;
  });
  return found;
}

/** Removes every copy that has been kept for 24 hours. */
export async function removeDuePhotos(): Promise<void> {
  try {
    const found = await onDue((cursor) => cursor.update({ ...(cursor.value as KeptPhoto), image: null }))
      // With no room even to note why, the photo still has to go.
      .catch(() => onDue((cursor) => cursor.delete()));
    if (found) changed();
  } catch {
    // Tried again at the next check.
  }
}
