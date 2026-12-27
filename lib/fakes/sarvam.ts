import { detectScriptLanguage } from "@/lib/scan/detect-language";
import type { SarvamService } from "@/lib/services/types";
import { respond, state, type SarvamOperation } from "./state";

function record(operation: SarvamOperation, request: object) {
  state.sarvamCalls.push({ operation, request: { ...request } });
  const [failure, ...later] = state.sarvamFailures.get(operation) ?? [];
  state.sarvamFailures.set(operation, later);
  if (failure) throw failure;
}

export const fakeSarvam: SarvamService = {
  ping: () => respond("sarvam"),
  async classify(request) {
    record("classify", request);
    const count = state.sarvamCalls.filter((c) => c.operation === "classify").length;
    const keyed = `fake-gate-job#${count}`;
    const jobId = state.sarvamJobResults.has(keyed) ? keyed : "fake-gate-job";
    return { job_id: jobId, status: "accepted", status_url: "", results_url: "" };
  },
  async extract(request) {
    record("extract", request);
    const count = state.sarvamCalls.filter((c) => c.operation === "extract").length;
    const keyed = `fake-read-job#${count}`;
    const jobId = state.sarvamJobResults.has(keyed) ? keyed : "fake-read-job";
    return { job_id: jobId, status: "accepted", run_id: "fake-run" };
  },
  async jobStatus(jobId) {
    record("jobStatus", { jobId });
    return {
      job_id: jobId,
      status: state.sarvamJobStatuses.get(jobId) ?? "completed",
      usage: {},
      created_at: "",
      updated_at: "",
    };
  },
  async jobResults(jobId) {
    record("jobResults", { jobId });
    const fallback = jobId === "fake-gate-job"
      ? { job_id: jobId, result: { type: "prescription", classification_status: "matched", confidence: 0.9 } }
      : { job_id: jobId, result: { medicines: [] }, annotations: { medicines: [] } };
    return (state.sarvamJobResults.get(jobId) ?? fallback) as Awaited<ReturnType<SarvamService["jobResults"]>>;
  },
  async chat(request) {
    record("chat", request);
    const response = state.sarvamChatResponses.shift();
    return (response ?? {
      id: "fake-chat",
      choices: [],
      created: 0,
      model: request.model,
      object: "chat.completion",
    }) as Awaited<ReturnType<SarvamService["chat"]>>;
  },
  async speak(request) {
    record("speak", request);
    await respond("sarvam");
    return { request_id: "fake-speech", audios: [Buffer.from("fake-wav").toString("base64")] };
  },
  async transliterate(request) {
    record("transliterate", request);
    return { request_id: "fake-transliteration", transliterated_text: request.input, source_language_code: request.source_language_code };
  },
  async translate(request) {
    record("translate", request);
    return { request_id: "fake-translation", translated_text: state.translations.get(request.input) ?? request.input, source_language_code: request.source_language_code };
  },
  async identifyLanguage(request) {
    record("identifyLanguage", request);
    return { request_id: "fake-identify", language_code: detectScriptLanguage(request.input) ?? "en-IN" };
  },
  async transcribe(request) {
    record("transcribe", request);
    const response = state.sarvamTranscribeResponses.shift();
    return { request_id: "fake-transcript", transcript: response?.transcript ?? "fake transcript", ...(response?.language_code ? { language_code: response.language_code } : {}) };
  },
};

