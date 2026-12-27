// What the server has still to be told, kept on the device until it has been. It
// outlives a reload; where IndexedDB is refused, it lasts for the visit.
import { errorCode } from "@/lib/errors";
import { deviceStore } from "./idb";

/** `token` tells a value from a later one under the same key. */
type Held<T> = { value: T; token: string };

/**
 * One queue. A later value under a key replaces the earlier one. `send` says
 * whether the server is done with a value: false, or throwing, keeps it for the
 * next flush. Flushes never overlap, so values arrive in the order they were chosen.
 */
export function createOutbox<T>(name: string, send: (key: string, value: T) => Promise<boolean>) {
  const transact = deviceStore(`nuskha-outbox-${name}`, "waiting");
  // Only what the device's store would not take.
  const unstored = new Map<string, Held<T>>();
  let changes: Promise<void> = Promise.resolve();
  let running: Promise<void> | null = null;
  let again = false;

  /** One change after another, so that the last one made is the one kept. */
  function change(work: () => Promise<void>): Promise<void> {
    changes = changes.then(work);
    return changes;
  }

  async function held(): Promise<[string, Held<T>][]> {
    await changes;
    const stored: [string, Held<T>][] = [];
    try {
      await transact("readonly", (store) => {
        const request = store.openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          stored.push([String(cursor.key), cursor.value as Held<T>]);
          cursor.continue();
        };
        return null;
      });
    } catch {
      // No store: what this visit holds is all there is.
    }
    return [...new Map([...stored, ...unstored])];
  }

  function put(key: string, value: T): Promise<void> {
    const entry: Held<T> = { value, token: `${Date.now()}-${Math.random()}` };
    return change(async () => {
      try {
        await transact("readwrite", (store) => store.put(entry, key));
        unstored.delete(key);
      } catch {
        unstored.set(key, entry);
      }
    });
  }

  /** Forgets one key, or all of them, without sending. With `token`, only if it has not changed since. */
  function drop(key?: string, token?: string): Promise<void> {
    return change(async () => {
      if (key === undefined) unstored.clear();
      else if (token === undefined || unstored.get(key)?.token === token) unstored.delete(key);
      await transact("readwrite", (store) => {
        if (key === undefined) store.clear();
        else if (token === undefined) store.delete(key);
        else {
          const found: IDBRequest<Held<T> | undefined> = store.get(key);
          found.onsuccess = () => {
            if (found.result?.token === token) store.delete(key);
          };
        }
        return null;
      }).catch((error) => {
        // P4: a code, never the key or the value.
        console.error(`outbox: ${name} not forgotten (${errorCode(error)})`);
      });
    });
  }

  async function sendAll(): Promise<void> {
    try {
      do {
        again = false;
        for (const [key, { value, token }] of await held()) {
          const done = await send(key, value).catch(() => false);
          if (done) await drop(key, token);
        }
      } while (again);
    } finally {
      running = null;
    }
  }

  return {
    put,
    drop: (key?: string) => drop(key),
    entries: async () => (await held()).map(([key, { value }]): [string, T] => [key, value]),
    flush(): Promise<void> {
      again = running !== null;
      running ??= sendAll();
      return running;
    },
  };
}
