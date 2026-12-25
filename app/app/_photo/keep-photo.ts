import { getSavedPrescription } from "@/lib/saved/device-store";
import { deletePhotos, writePhoto } from "@/lib/saved/photo-store";
import * as api from "../_components/scan-api";
import { smallCopy } from "./small-copy";

/** Those whose copy was dropped, so that one still being shrunk is not written after all. */
const dropped = new Set<string>();

/** Keeps the small copy of a file the server has been sent, at `keptAt`. Never rejects. */
export async function keepPhoto(id: string, file: File, keptAt: number): Promise<void> {
  dropped.delete(id);
  try {
    const image = await smallCopy(file);
    const wanted = () => !dropped.has(id) && (api.savedScan()?.id === id || getSavedPrescription(id) !== null);
    await writePhoto(id, { keptAt, image }, wanted);
  } catch (error) {
    // A file the browser cannot draw: there is no copy, and the reading goes on.
    console.warn("Photo copy not made:", id, error);
  }
}

/** Removes the copy of a reading that was refused, failed or left. A saved prescription keeps its own. */
export async function dropPhotoCopy(id: string): Promise<void> {
  if (getSavedPrescription(id)) return;
  dropped.add(id);
  await deletePhotos(id);
}
