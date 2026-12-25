// The audio of saved prescriptions, kept on the device (R7.1, R8.16). Nothing here
// rejects: with a full or unavailable store a clip is simply not kept.
import type { Language } from "@/lib/records";
import { deviceStore } from "./idb";

export type KeptClip = {
  language: Language;
  /** The sentence that was spoken, so that audio is never played for other words (S5). */
  text: string;
  pace: number;
  audio: Blob;
};

const transact = deviceStore("nuskha-audio", "clips");

/** One transaction, which gives null, and says why, when it does not go through. */
const inStore = <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | null) =>
  transact(mode, work).catch((error: unknown) => {
    console.warn(`Clip store ${mode} failed:`, error);
    return null;
  });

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
