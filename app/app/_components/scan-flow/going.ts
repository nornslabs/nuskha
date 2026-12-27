// What the patient has deleted and the server may still hold, one or everything.
import { flushDeleteEverything, waitingSince } from "./delete-everything";
import { flushPendingDeletes, isDeleted, pendingDeletes } from "./pending-deletes";

export async function flushDeletes(account: string | null): Promise<void> {
  await Promise.all([flushDeleteEverything(), flushPendingDeletes(account)]);
}

type OnServer = { id: string; createdAt?: string };

/** Says of what the server has whether it is still to be deleted. */
export async function whatIsGoing(account: string | null): Promise<(scan: OnServer) => boolean> {
  const [pending, everythingUpTo] = await Promise.all([pendingDeletes(account), waitingSince(account)]);
  return ({ id, createdAt }) =>
    isDeleted(id) ||
    pending.has(id) ||
    (everythingUpTo !== null && createdAt !== undefined && Date.parse(createdAt) <= everythingUpTo);
}
