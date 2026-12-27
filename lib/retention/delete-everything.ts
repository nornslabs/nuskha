// "Delete everything" on the server (R12.46).
import { getServices } from "@/lib/services";
import { deleteScan, inBatches, withdrawScan } from "./workflow";

/**
 * Deletes every prescription the user had at `asOf`, in any status, and the
 * conversations that held them. True once none is left. What could not be
 * deleted stays on record, so asking again finishes the job.
 */
export async function deleteEverything(userId: string, asOf: Date): Promise<boolean> {
  const { database } = getServices();
  const job = "delete everything";
  // Before looking: an upload still being stored has no record to be found by, and checks this once it has.
  await database.recordDeleteEverything(userId, asOf);
  const ids = await database.listUserScanIds(userId, asOf);

  // All of them first: a file that will not go must not keep a link open, or a
  // scan where the same paper would be found again.
  await inBatches(job, ids, (id) => id, async (id) => {
    await withdrawScan(id);
    return {};
  });
  await inBatches(job, ids, (id) => id, deleteScan);
  await database.deleteEmptyConversations(userId, asOf);
  await database.deleteAllMemory(userId);

  const [remainingScans, remainingFacts, remainingEpisodes] = await Promise.all([
    database.listUserScanIds(userId, asOf),
    database.listMemoryFacts(userId),
    database.listMemoryEpisodes(userId),
  ]);
  return remainingScans.length === 0 && remainingFacts.length === 0 && remainingEpisodes.length === 0;
}
