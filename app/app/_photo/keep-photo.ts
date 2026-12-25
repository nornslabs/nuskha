import { getSavedPrescription } from "@/lib/saved/device-store";
import { writePhoto } from "@/lib/saved/photo-store";
import * as api from "../_components/scan-api";
import { smallCopy } from "./small-copy";

/** Keeps the small copy of a file the server has just been sent. Never rejects. */
export async function keepPhoto(id: string, file: File): Promise<void> {
  // The 24 hours run from the sending, however long the shrinking takes.
  const keptAt = Date.now();
  try {
    const image = await smallCopy(file);
    const wanted = () => api.savedScan()?.id === id || getSavedPrescription(id) !== null;
    await writePhoto(id, { keptAt, image }, wanted);
  } catch (error) {
    // A file the browser cannot draw: there is no copy, and the reading goes on.
    console.warn("Photo copy not made:", error);
  }
}
