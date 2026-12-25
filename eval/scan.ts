import { extname } from "node:path";
import type { Language } from "@/lib/records";
import { confirmReadAnyway, createScan, pollScan } from "@/lib/scan/workflow";
import type { ScanResult } from "@/lib/scan/types";
import { deletePrescriptionData } from "@/lib/share/workflow";

const GIVE_UP_MS = 5 * 60 * 1_000;

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

export type Scanned = {
  result: ScanResult;
  /** The gate stopped it. Unless asked to stop there, it was then read after "Read it anyway". */
  gateStopped: boolean;
};

/**
 * Takes one photo through the app's own scan, as the screen does: upload, then
 * poll until it is finished, or with `stopAtGate` until the gate has answered
 * and before anything is spent on reading. Nothing of it is left in the database or storage.
 */
export async function scanPhoto(
  photo: { data: Uint8Array<ArrayBuffer>; name: string; language: Language },
  pollMs: number,
  { stopAtGate = false }: { stopAtGate?: boolean } = {},
): Promise<Scanned> {
  const extension = extname(photo.name).toLowerCase();
  const file = new File([photo.data], `photo${extension}`, { type: TYPES[extension] });
  const created = await createScan({ file, language: photo.language });
  const secret = created.secret ?? null;
  try {
    const deadline = Date.now() + GIVE_UP_MS;
    let result: ScanResult = created;
    let gateStopped = false;
    while (result.status !== "ready" && result.status !== "failed") {
      if (stopAtGate && (result.status === "rejected" || result.status === "reading")) {
        gateStopped = result.status === "rejected";
        break;
      }
      if (result.status === "rejected") {
        if (gateStopped) break;
        gateStopped = true;
        result = (await confirmReadAnyway(created.id, secret, true)) ?? result;
        continue;
      }
      if (Date.now() > deadline) throw new Error("scan did not finish in time");
      await new Promise((resolve) => setTimeout(resolve, pollMs));
      result = (await pollScan(created.id, secret)) ?? result;
    }
    return { result, gateStopped };
  } finally {
    await deletePrescriptionData(created.id, secret);
  }
}
