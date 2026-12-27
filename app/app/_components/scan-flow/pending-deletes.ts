// Removing the server's copy, now or once the phone is back online (R7.22).
import { createAccountOutbox } from "@/lib/saved/account-outbox";
import * as api from "../scan-api";

// By prescription, the secret this device holds for it.
const outbox = createAccountOutbox<string>("deletes", (account, id, secret) => api.deleteScan(account, { id, secret }));

// A list the server made before one of these was deleted still names it.
const deleted = new Set<string>();

export const isDeleted = (id: string): boolean => deleted.has(id);

/** Kept on the device before it is sent, so that closing the app does not lose it. */
export async function deleteFromServer(account: string | null, { id, secret }: api.Scan): Promise<void> {
  deleted.add(id);
  if (!account) return;
  await outbox.put(account, id, secret);
  await outbox.flush(account);
}

/** Those still failing stay queued for the next reconnect. */
export const flushPendingDeletes = (account: string | null): Promise<void> => outbox.flush(account);

/** The ids of what the server has still to delete. */
export const pendingDeletes = async (account: string | null): Promise<ReadonlySet<string>> =>
  new Set((await outbox.entries(account)).map(([id]) => id));
