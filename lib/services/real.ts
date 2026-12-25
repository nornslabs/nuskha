import "server-only";
import { BlobNotFoundError, head } from "@vercel/blob";
import { createAdminClient } from "@/lib/db";
import { createSarvamClient } from "@/lib/sarvam/client";
import type { Services } from "./types";

// Never written: asking for it costs one cheap read and proves the token works.
const PING_PATH = "health/ping";
const PING_TIMEOUT_MS = 5_000;

export const realServices: Services = {
  sarvam: {
    // Authenticated, but starts no job and sends no document.
    async ping() {
      await createSarvamClient().docAi.getCapabilities({
        timeoutInSeconds: PING_TIMEOUT_MS / 1_000,
      });
    },
  },
  database: {
    async ping() {
      const { error, status } = await createAdminClient()
        .rpc("ping")
        .abortSignal(AbortSignal.timeout(PING_TIMEOUT_MS));
      if (error) throw Object.assign(new Error("database ping failed"), { code: error.code || status });
    },
  },
  storage: {
    async ping() {
      try {
        await head(PING_PATH, { abortSignal: AbortSignal.timeout(PING_TIMEOUT_MS) });
      } catch (error) {
        if (!(error instanceof BlobNotFoundError)) throw error;
      }
    },
  },
};
