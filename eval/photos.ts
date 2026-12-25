import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Settings a table needs to put a photo through the real scan. */
export const SCAN_NEEDS = ["SARVAM_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "BLOB_READ_WRITE_TOKEN"] as const;

/** What a photo is called in what is printed: its file name without the extension. */
export const photoId = (name: string) => name.replace(/\.\w+$/, "");

export async function photoBytes(dir: string, name: string) {
  return new Uint8Array(await readFile(join(dir, name)));
}
