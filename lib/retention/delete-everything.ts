// "Delete everything" on the server (R12.46).
import { getServices } from "@/lib/services";
import { deleteScan, forEach } from "./workflow";

/**
 * Deletes every prescription the user had at `asOf`, in any status, and the
 * conversations that held them. True once none is left. What could not be
 * deleted stays on record, so asking again finishes the job.
 */
export async function deleteEverything(userId: string, asOf: Date): Promise<boolean> {
  const { database } = getServices();
  const ids = await database.listUserScanIds(userId, asOf);

  // Links first, all of them: a file that will not go must not keep one open.
  await forEach(ids, (id) => id, async (id) => {
    await database.deleteShareLinks(id);
    return {};
  });
  await forEach(ids, (id) => id, deleteScan);
  await database.deleteEmptyConversations(userId, asOf);

  return (await database.listUserScanIds(userId, asOf)).length === 0;
}
