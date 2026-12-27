import "server-only";
import { openFdaMedicineInfo } from "@/lib/medicine-info/openfda";
import { createSarvamClient } from "@/lib/sarvam/client";
import { supabaseDatabase } from "./database";
import { blobStorage } from "./storage";
import { PING_TIMEOUT_MS } from "./timeouts";
import type { CallOptions, ChatResponse, Services } from "./types";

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
    transliterate: async (request, options) => sarvam().text.transliterate(request, requestOptions(options)),
    translate: async (request, options) => sarvam().text.translate(request, requestOptions(options)),
    identifyLanguage: async (request, options) => sarvam().text.identifyLanguage(request, requestOptions(options)),
    transcribe: async (request, options) =>
      sarvam().speechToText.transcribe(request, requestOptions(options)),
  },
  database: supabaseDatabase,
  storage: blobStorage,
  medicineInfo: openFdaMedicineInfo,
};
