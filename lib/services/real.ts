import "server-only";
import { BlobNotFoundError, head } from "@vercel/blob";
import { createAdminClient } from "@/lib/db";
import { createSarvamClient } from "@/lib/sarvam/client";
import type { CallOptions, ChatResponse, Services } from "./types";

// Never written: asking for it costs one cheap read and proves the token works.
const PING_PATH = "health/ping";
const PING_TIMEOUT_MS = 5_000;
const DATABASE_TIMEOUT_MS = 5_000;

/** P4: the database's own message can echo content, so only its code is kept. */
const databaseError = (what: string, code: string | number) =>
  Object.assign(new Error(`database ${what} failed`), { code });

const sarvam = () => createSarvamClient();
// The client already has retries off; the timeout is the caller's to choose.
const requestOptions = ({ timeoutInSeconds }: CallOptions) => ({ timeoutInSeconds });

export const realServices: Services = {
  sarvam: {
    // Authenticated, but starts no job and sends no document.
    async ping() {
      await sarvam().docAi.getCapabilities({
        timeoutInSeconds: PING_TIMEOUT_MS / 1_000,
      });
    },
    classify: async (request, options) => sarvam().docAi.classify(request, requestOptions(options)),
    extract: async (request, options) => sarvam().docAi.extract(request, requestOptions(options)),
    jobStatus: async (jobId, options) => sarvam().docAi.getStatus(jobId, {}, requestOptions(options)),
    jobResults: async (jobId, options) => sarvam().docAi.getResults(jobId, {}, requestOptions(options)),
    chat: async (request, options) =>
      sarvam().chat.completions(
        { ...request, stream: false },
        requestOptions(options),
      ) as Promise<ChatResponse>,
    speak: async (request, options) => sarvam().textToSpeech.convert(request, requestOptions(options)),
    transcribe: async (request, options) =>
      sarvam().speechToText.transcribe(request, requestOptions(options)),
  },
  database: {
    async ping() {
      const { error, status } = await createAdminClient()
        .rpc("ping")
        .abortSignal(AbortSignal.timeout(PING_TIMEOUT_MS));
      if (error) throw databaseError("ping", error.code || status);
    },
    async takeRateLimit({ key, limit, windowSeconds }) {
      const { data, error, status } = await createAdminClient()
        .rpc("take_rate_limit", { p_key: key, p_limit: limit, p_window_seconds: windowSeconds })
        .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS));
      if (error) throw databaseError("rate limit", error.code || status);
      // Milliseconds until a slot frees up; 0 means one was taken.
      const waitMs = Number(data);
      return waitMs === 0 ? { allowed: true } : { allowed: false, retryAfterMs: waitMs };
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
