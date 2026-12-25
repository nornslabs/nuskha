import "server-only";
import { createSarvamClient } from "@/lib/sarvam/client";
import { supabaseDatabase } from "./database";
import { blobStorage } from "./storage";
import type { Services } from "./types";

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
  database: supabaseDatabase,
  storage: blobStorage,
};
