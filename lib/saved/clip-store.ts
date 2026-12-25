// The audio of saved prescriptions, kept on the device (R7.1, R8.16). Nothing here
// rejects: with a full or unavailable store a clip is simply not kept.
import type { Language } from "@/lib/records";

export type KeptClip = {
  language: Language;
  /** The sentence that was spoken, so that audio is never played for other words (S5). */
  text: string;
  pace: number;
  audio: Blob;
};

const DB_NAME = "nuskha-audio";
const STORE = "clips";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** One transaction. `work` is called once the store is open, and may decide to do nothing. */
async function inStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T> | null,
): Promise<T | null> {
  try {
    const db = await open();
    try {
      return await new Promise<T | null>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = work(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request?.result ?? null);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

/** Keys are [prescription, clip], and an array sorts after every string. */
const clipsOf = (id: string) => IDBKeyRange.bound([id], [id, []]);

export async function readClip(id: string, name: string): Promise<KeptClip | null> {
  return (await inStore<KeptClip | undefined>("readonly", (store) => store.get([id, name]))) ?? null;
}

/** `wanted` is asked at the last moment, so that audio is not written back after a delete. */
export async function writeClip(id: string, name: string, clip: KeptClip, wanted: () => boolean): Promise<void> {
  await inStore("readwrite", (store) => (wanted() ? store.put(clip, [id, name]) : null));
}

/** One prescription's audio, or all of it. */
export async function deleteClips(id?: string): Promise<void> {
  await inStore("readwrite", (store) => (id === undefined ? store.clear() : store.delete(clipsOf(id))));
}
