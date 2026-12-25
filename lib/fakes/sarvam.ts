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
    return { job_id: "fake-gate-job", status: "accepted", status_url: "", results_url: "" };
  },
  async extract(request) {
    record("extract", request);
    return { job_id: "fake-read-job", status: "accepted", run_id: "fake-run" };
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
    return { id: "fake-chat", choices: [], created: 0, model: request.model, object: "chat.completion" };
  },
  async speak(request) {
    record("speak", request);
    return { request_id: "fake-speech", audios: [""] };
  },
  async transcribe(request) {
    record("transcribe", request);
    return { request_id: "fake-transcript", transcript: "fake transcript" };
  },
};

