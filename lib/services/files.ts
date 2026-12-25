// Removing stored files. A failure never stops the caller, and is logged by id and code only (P4).
import { errorCode } from "@/lib/errors";
import { getServices } from "./index";

const idIn = (path: string) => /^prescriptions\/([^/]+)\//.exec(path)?.[1] ?? "unknown";

const logFailure = (action: "delete" | "list", path: string, error: unknown) =>
  console.error(`storage: ${action} failed id=${idIn(path)} (${errorCode(error)})`);

export async function deleteFiles(paths: Iterable<string>): Promise<void> {
  const { storage } = getServices();
  await Promise.all(
    [...new Set(paths)].map((path) => storage.delete(path).catch((error) => logFailure("delete", path, error))),
  );
}

/** What is saved under a prescription's folder, or nothing when storage cannot say. */
export async function listFiles(prefix: string): Promise<string[]> {
  return getServices().storage.list(prefix).catch((error) => {
    logFailure("list", prefix, error);
    return [];
  });
}
