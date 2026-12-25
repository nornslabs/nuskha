// Removing the server's copy, now or once the phone is back online (R7.22).
import { clearPendingServerDelete, listPendingServerDeletes, queuePendingServerDelete } from "@/lib/saved/device-store";
import * as api from "../scan-api";

export async function deleteFromServer(scan: api.Scan): Promise<void> {
  if (!(await api.deleteScan(scan))) queuePendingServerDelete(scan.id, scan.secret);
}

/** Those still failing stay queued for the next reconnect. */
export async function flushPendingDeletes(): Promise<void> {
  for (const entry of listPendingServerDeletes()) {
    if (await api.deleteScan(entry)) clearPendingServerDelete(entry.id);
  }
}
