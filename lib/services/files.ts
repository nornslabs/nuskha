// Removing stored files. A failure never stops the caller, and is logged by id and code only (P4).
import { errorCode } from "@/lib/errors";
import { getServices } from "./index";

const idIn = (path: string) => /^prescriptions\/([^/]+)\//.exec(path)?.[1] ?? "unknown";

const logFailure = (action: "delete" | "list", path: string, error: unknown) =>
  console.error(`storage: ${action} failed id=${idIn(path)} (${errorCode(error)})`);

/** Returns the paths that are now gone. */
export async function deleteFiles(paths: Iterable<string>): Promise<string[]> {
  const { storage } = getServices();
  const gone = await Promise.all(
    [...new Set(paths)].map((path) =>
      storage.delete(path).then(
        () => [path],
        (error) => {
          logFailure("delete", path, error);
          return [];
        },
      ),
    ),
  );
  return gone.flat();
}

/**
 * Saves a file made for a prescription. One that was deleted meanwhile keeps
 * nothing: its folder has been emptied already, so the file goes again.
 */
export async function saveForPrescription(
  id: string,
  path: string,
  data: Uint8Array<ArrayBuffer>,
  contentType: string,
  options?: { ttlDays?: number },
): Promise<void> {
  const { database, storage } = getServices();
  await storage.save(path, data, contentType, options);
  if (!(await database.isKept(id))) await storage.delete(path);
}

/** What is saved under a prescription's folder, or nothing when storage cannot say. */
export async function listFiles(prefix: string): Promise<string[]> {
  return getServices().storage.list(prefix).catch((error) => {
    logFailure("list", prefix, error);
    return [];
  });
}
