import { extname } from "node:path";
import { createAdminClient } from "@/lib/db";
import type { Language } from "@/lib/records";
import { confirmReadAnyway, createScan, pollScan } from "@/lib/scan/workflow";
import type { ScanResult } from "@/lib/scan/types";
import { deletePrescriptionData } from "@/lib/share/workflow";

let cachedEvalUserId: Promise<string | null> | null = null;

async function resolveEvalUserId(): Promise<string | null> {
  if (process.env.NUSKHA_FAKES === "1") return null;
  if (process.env.EVAL_USER_ID?.trim()) return process.env.EVAL_USER_ID.trim();
  if (!cachedEvalUserId) {
    cachedEvalUserId = createAdminClient()
      .auth.admin.listUsers({ page: 1, perPage: 1 })
      .then(({ data, error }) => {
        if (error) return null;
        return data.users[0]?.id ?? null;
      })
      .catch(() => null);
  }
  return cachedEvalUserId;
}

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

type ScanOptions = {
  stopAtGate?: boolean;
  /** What the app does next with a finished scan, before it is deleted. */
  onReady?: (id: string, secret: string | null) => Promise<void>;
};

/**
 * Takes one photo through the app's own scan, as the screen does: upload, then
 * ask at once and every `pollMs` until it is finished, or with `stopAtGate` until the gate has answered
 * and before anything is spent on reading. Nothing of it is left in the database or storage.
 */
export async function scanPhoto(
  photo: { data: Uint8Array<ArrayBuffer>; name: string; language: Language },
  pollMs: number,
  { stopAtGate = false, onReady }: ScanOptions = {},
): Promise<Scanned> {
  const extension = extname(photo.name).toLowerCase();
  const file = new File([photo.data], `photo${extension}`, { type: TYPES[extension] });
  const userId = await resolveEvalUserId();
  const created = await createScan({ file, language: photo.language, userId });
  const secret = created.secret ?? null;
  try {
    const deadline = Date.now() + GIVE_UP_MS;
    let result: ScanResult = created;
    let gateStopped = false;
    let polled = false;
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
      if (polled) await new Promise((resolve) => setTimeout(resolve, pollMs));
      polled = true;
      result = (await pollScan(created.id, secret)) ?? result;
    }
    if (result.status === "ready") await onReady?.(created.id, secret);
    return { result, gateStopped };
  } finally {
    await deletePrescriptionData(created.id, secret);
  }
}
