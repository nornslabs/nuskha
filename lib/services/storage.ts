import "server-only";
import { BlobNotFoundError, del, get, head, list, put } from "@vercel/blob";
import { PING_TIMEOUT_MS } from "./timeouts";
import type { StorageService } from "./types";

// Never written: asking for it costs one cheap read and proves the token works.
const PING_PATH = "health/ping";
// Covers the whole download, not only the first byte.
const TRANSFER_TIMEOUT_MS = 30_000;

export const blobStorage: StorageService = {
  async ping() {
    try {
      await head(PING_PATH, { abortSignal: AbortSignal.timeout(PING_TIMEOUT_MS) });
    } catch (error) {
      if (!(error instanceof BlobNotFoundError)) throw error;
    }
  },

  // No ttlDays: it deletes at a UTC midnight, up to 48 hours out, so it cannot
  // keep the 24-hour promise for photos (P1).
  async save(path, data, contentType, options) {
    await put(path, Buffer.from(data), {
      access: "private",
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
      ...(options?.ttlDays === undefined ? {} : { ttlDays: options.ttlDays }),
      abortSignal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
    });
  },

  async read(path) {
    const file = await get(path, {
      access: "private",
      // A replaced file must not be served from the cache.
      useCache: false,
      abortSignal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
    });
    if (file?.statusCode !== 200) return null;
    return { body: file.stream, contentType: file.blob.contentType };
  },

  async delete(path) {
    await del(path, { abortSignal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS) });
  },

  async list(prefix) {
    const paths: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix, cursor, abortSignal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS) });
      paths.push(...page.blobs.map(({ pathname }) => pathname));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return paths;
  },
};
