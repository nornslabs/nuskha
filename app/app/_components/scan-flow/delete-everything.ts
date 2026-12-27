// "Delete everything" on the server: at once, or as soon as it can be reached (R12.46).
import { useSyncExternalStore } from "react";
import { createOutbox } from "@/lib/saved/outbox";
import * as api from "../scan-api";

// By account, when each last asked. The server refuses one while another account
// is signed in, so it waits for its own.
const outbox = createOutbox("delete-everything", api.deleteEverything);

// When it was last asked for on this visit. What was on its way then is too old to show.
let askedAt = 0;
let unfinished: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Those still failing stay queued for the next reconnect. */
export async function flushDeleteEverything(): Promise<void> {
  await outbox.flush();
  unfinished = new Set((await outbox.entries()).map(([account]) => account));
  listeners.forEach((listener) => listener());
}

/** Kept on the device before it is sent, so that closing the app does not lose it. */
export async function deleteEverythingOnServer(account: string): Promise<void> {
  askedAt = Date.now();
  await outbox.put(account, askedAt);
  await flushDeleteEverything();
}

/** True when everything was deleted at `time` or after it, on this visit. */
export const deletedEverythingSince = (time: number): boolean => askedAt >= time;

/** When this account asked, if its delete is not finished. */
export async function waitingSince(account: string | null): Promise<number | null> {
  return new Map(await outbox.entries()).get(account ?? "") ?? null;
}

/** True after a try that left something of this account's on the server. */
export const useDeleteUnfinished = (account: string | null): boolean =>
  useSyncExternalStore(subscribe, () => account !== null && unfinished.has(account), () => false);
