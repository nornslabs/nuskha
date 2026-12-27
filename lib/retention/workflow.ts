// The hourly cleanup (R7.23). Files go before the record that names them, so that
// whatever could not be deleted is still on record and is tried again next time.
import { errorCode } from "@/lib/errors";
import type { SavedPrescription, ShareLink } from "@/lib/records";
import { getServices } from "@/lib/services";
import { deleteFiles } from "@/lib/services/files";
import { PHOTO_DUE_MS, RETENTION_MS } from "./limits";

const AT_ONCE = 10;

export type CleanupResult = {
  deletedPrescriptions: number;
  deletedPhotos: number;
  deletedShareLinks: number;
  deletedFiles: number;
};

type Deleted = Partial<CleanupResult>;

function groupBy<T>(items: readonly T[], key: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups];
}

/** Does `job` for each item, a few at a time. One that fails is logged by id and code (P4) and left for the next try. */
export async function inBatches<T>(
  job: string,
  items: readonly T[],
  prescriptionId: (item: T) => string,
  remove: (item: T) => Promise<Deleted>,
): Promise<Deleted[]> {
  const results: Deleted[] = [];
  for (let start = 0; start < items.length; start += AT_ONCE) {
    const batch = items.slice(start, start + AT_ONCE).map((item) =>
      remove(item).catch((error): Deleted => {
        console.error(`${job}: failed id=${prescriptionId(item)} (${errorCode(error)})`);
        return {};
      }),
    );
    results.push(...(await Promise.all(batch)));
  }
  return results;
}

/** Every file on record for a prescription, and everything else in its folder. */
function prescriptionFiles(prescription: SavedPrescription, inFolder: readonly string[]): string[] {
  const recorded = [
    prescription.photoPath,
    ...prescription.medicines.map(({ clipPath }) => clipPath),
    ...prescription.messages.map(({ clipPath }) => clipPath),
  ];
  return [...new Set([...recorded.filter((path) => path !== null), ...inFolder])];
}

/** Takes a scan out of every list and closes its links, before any file goes. */
export async function withdrawScan(id: string): Promise<void> {
  const { database } = getServices();
  await database.startDeleting(id);
  await database.deleteShareLinks(id);
}

/** One whole prescription. Its record stays while any of its files does, so that it can be tried again. */
export async function deleteScan(id: string): Promise<Deleted> {
  const { database, storage } = getServices();
  await withdrawScan(id);
  const prescription = await database.findPrescription(id);
  if (!prescription) return {};
  const paths = prescriptionFiles(prescription, await storage.list(`prescriptions/${id}/`));
  const deleted = await deleteFiles(paths);
  if (deleted.length < paths.length) return { deletedFiles: deleted.length };
  await database.deletePrescription(id);
  return { deletedPrescriptions: 1, deletedFiles: deleted.length };
}

async function deleteAbandonedScan(id: string): Promise<Deleted> {
  return (await getServices().database.startDeletingAbandoned(id)) ? deleteScan(id) : {};
}

async function deletePhotos(prescriptionId: string, paths: string[]): Promise<Deleted> {
  const deleted = await deleteFiles(paths);
  if (deleted.length > 0) await getServices().database.forgetPhotos(prescriptionId, deleted);
  return { deletedPhotos: deleted.length, deletedFiles: deleted.length };
}

/** Links made before each had its own audio may share one file, which goes with the last of them. */
async function deleteSharedAudio(audioPath: string, links: readonly ShareLink[], now: Date): Promise<Deleted> {
  const { database } = getServices();
  const deleted = (await database.isAudioShared(audioPath, now)) ? null : await deleteFiles([audioPath]);
  if (deleted?.length === 0) return {};
  for (const { token } of links) await database.deleteShareLink(token);
  return { deletedShareLinks: links.length, deletedFiles: deleted?.length ?? 0 };
}

/**
 * Deletes photos before they are a day old, whole scans of a day that no one can
 * open, and shared audio past its 48 hours. Prescriptions, clips and chat stay (R12.44).
 */
export async function runRetentionCleanup(now = new Date()): Promise<CleanupResult> {
  const { database } = getServices();
  const before = (ageMs: number) => new Date(now.getTime() - ageMs);

  const scans = await inBatches("cleanup", await database.listScansToDelete(before(RETENTION_MS)), (id) => id, deleteAbandonedScan);
  const photos = await inBatches(
    "cleanup",
    groupBy(await database.listPhotos(before(PHOTO_DUE_MS)), (photo) => photo.prescriptionId),
    ([id]) => id,
    ([id, stored]) => deletePhotos(id, [...new Set(stored.map(({ path }) => path))]),
  );
  const shared = await inBatches(
    "cleanup",
    groupBy(await database.listExpiredShareLinks(now), (link) => link.audioPath),
    ([, links]) => links[0].prescriptionId,
    ([audioPath, links]) => deleteSharedAudio(audioPath, links, now),
  );

  const results = [...scans, ...photos, ...shared];
  const total = (key: keyof CleanupResult) => results.reduce((sum, deleted) => sum + (deleted[key] ?? 0), 0);
  return {
    deletedPrescriptions: total("deletedPrescriptions"),
    deletedPhotos: total("deletedPhotos"),
    deletedShareLinks: total("deletedShareLinks"),
    deletedFiles: total("deletedFiles"),
  };
}
