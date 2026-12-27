// Removing the server's copy, now or once the phone is back online (R7.22).
import { clearPendingServerDelete, listPendingServerDeletes, queuePendingServerDelete } from "@/lib/saved/device-store";
import * as api from "../scan-api";

// A list the server made before one of these was deleted still names it.
const deleted = new Set<string>();

export const isDeleted = (id: string): boolean => deleted.has(id);

export async function deleteFromServer(scan: api.Scan): Promise<void> {
  deleted.add(scan.id);
  if (!(await api.deleteScan(scan))) queuePendingServerDelete(scan.id, scan.secret);
}

/** Those still failing stay queued for the next reconnect. */
export async function flushPendingDeletes(): Promise<void> {
  for (const entry of listPendingServerDeletes()) {
    if (await api.deleteScan(entry)) clearPendingServerDelete(entry.id);
  }
}
