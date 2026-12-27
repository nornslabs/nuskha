import "server-only";
import { getServices } from "@/lib/services";
import type {
  ChatRequest,
  ClassifyRequest,
  ExtractRequest,
  IdentifyLanguageRequest,
  SarvamService,
  SpeakRequest,
  TranscribeRequest,
  TransliterateRequest,
  TranslateRequest,
} from "@/lib/services/types";
import { attempt } from "./attempt";

export { SarvamBusyError, SarvamError } from "./attempt";

/** R1.9. The gate (`classify`) is missing: see `startGate`. */
const MODELS = {
  read: "sarvam-vision-v1",
  explain: "sarvam-105b",
  answer: "sarvam-105b-conversations",
  agent: "sarvam-105b",
  label: "sarvam-105b-conversations",
  speak: "bulbul:v4-flash",
  listen: "saaras:v4",
  translate: "mayura:v1",
} as const;

/** R1.11, counted across every server instance. */
const LIMITS = {
  read: { key: "sarvam:read", limit: 30, windowSeconds: 60 },
  gate: { key: "sarvam:gate", limit: 100, windowSeconds: 60 },
} as const;

const TIMEOUT_SECONDS = 20;

const sarvam = (): SarvamService => getServices().sarvam;
const options = { timeoutInSeconds: TIMEOUT_SECONDS };

/** One key for a job and its retries, so a retry cannot create a second job. */
const withIdempotencyKey = <T extends object>(request: T, key?: string) => ({
  ...request,
  "Idempotency-Key": key ?? crypto.randomUUID(),
});

/**
 * The gate. R1.9 asks for `sarvam-vision-v1`, but classify has no model
 * parameter in Sarvam's API or SDK (1.1.25), so none is sent.
 */
export function startGate(request: ClassifyRequest, idempotencyKey?: string) {
  const job = withIdempotencyKey(request, idempotencyKey);
  return attempt("gate", () => sarvam().classify(job, options), LIMITS.gate);
}

export function startRead(request: Omit<ExtractRequest, "model">, idempotencyKey?: string) {
  const job = withIdempotencyKey({ ...request, model: MODELS.read }, idempotencyKey);
  return attempt("read", () => sarvam().extract(job, options), LIMITS.read);
}

/** Where a gate or read job has got to. */
export function jobStatus(jobId: string) {
  return attempt("job status", () => sarvam().jobStatus(jobId, options));
}

export function jobResults(jobId: string) {
  return attempt("job results", () => sarvam().jobResults(jobId, options));
}

type ExplainRequest = Omit<ChatRequest, "model" | "reasoning_effort"> & {
  reasoning_effort?: ChatRequest["reasoning_effort"] | null;
};

export function explain(request: ExplainRequest) {
  return attempt(
    "explain",
    () => sarvam().chat({ ...request, model: MODELS.explain } as ChatRequest, options),
  );
}

export function answer(request: Omit<ChatRequest, "model">) {
  return attempt("answer", () => sarvam().chat({ ...request, model: MODELS.answer }, options));
}

/** Measured in #201: with less reasoning it picks the wrong tool, and with fewer tokens it runs out of them. */
const AGENT_SETTINGS = {
  model: MODELS.agent,
  reasoning_effort: "low",
  tool_choice: "auto",
  max_tokens: 4_096,
  temperature: 0,
} as const;

/** One turn of the agent. Retries included, it ends by `deadline`, a time in milliseconds. */
export function agentStep(request: Pick<ChatRequest, "messages" | "tools">, deadline: number) {
  return attempt(
    "agent",
    () => sarvam().chat({ ...request, ...AGENT_SETTINGS }, { timeoutInSeconds: (deadline - Date.now()) / 1_000 }),
    undefined,
    deadline,
  );
}

/**
 * Picks phrases out of a medicine label. Its messages hold public label text only.
 * Retries included, it ends by `deadline`, a time in milliseconds.
 */
export function readMedicineLabel(messages: ChatRequest["messages"], deadline: number) {
  return attempt(
    "label",
    () => sarvam().chat(
      { messages, model: MODELS.label, temperature: 0, response_format: { type: "json_object" }, max_tokens: 600 },
      { timeoutInSeconds: Math.max(1, (deadline - Date.now()) / 1_000) },
    ),
    undefined,
    deadline,
  );
}

export function speak(request: Omit<SpeakRequest, "model">) {
  return attempt("speak", () => sarvam().speak({ ...request, model: MODELS.speak }, options));
}

export function transliterate(request: TransliterateRequest) {
  return attempt("transliterate", () => sarvam().transliterate(request, options));
}

export function translate(request: TranslateRequest) {
  return attempt(
    "translate",
    () => sarvam().translate({ ...request, model: MODELS.translate }, options),
  );
}

export function identifyLanguage(request: IdentifyLanguageRequest) {
  return attempt("identifyLanguage", () => sarvam().identifyLanguage(request, options));
}

export function listen(request: Omit<TranscribeRequest, "model">) {
  return attempt("listen", () => sarvam().transcribe({ ...request, model: MODELS.listen }, options));
}
