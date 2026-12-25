import type {
  DatabaseService,
  RateLimit,
  SarvamService,
  ServiceName,
  Services,
} from "@/lib/services/types";

type SarvamOperation = Exclude<keyof SarvamService, "ping">;
type SarvamCall = { operation: SarvamOperation; request: Record<string, unknown> };

const createState = () => ({
  failures: new Map<ServiceName, Error>(),
  hanging: new Set<ServiceName>(),
  sarvamCalls: [] as SarvamCall[],
  sarvamFailures: new Map<SarvamOperation, Error[]>(),
  // Rate limit key to the times its slots expire.
  rateLimits: new Map<string, number[]>(),
});

// Held on globalThis because a production Next server may load this module once
// per route bundle, and every route has to see the same fake.
const globals = globalThis as { nuskhaFakes?: ReturnType<typeof createState> };
const state = (globals.nuskhaFakes ??= createState());

function createFakeService(name: ServiceName) {
  return {
    async ping() {
      if (state.hanging.has(name)) await new Promise<never>(() => {});
      const failure = state.failures.get(name);
      if (failure) throw failure;
    },
  };
}

function record(operation: SarvamOperation, request: object) {
  state.sarvamCalls.push({ operation, request: { ...request } });
  const [failure, ...later] = state.sarvamFailures.get(operation) ?? [];
  state.sarvamFailures.set(operation, later);
  if (failure) throw failure;
}

const fakeSarvam: SarvamService = {
  ...createFakeService("sarvam"),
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
    return { job_id: jobId, status: "completed", usage: {}, created_at: "", updated_at: "" };
  },
  async jobResults(jobId) {
    record("jobResults", { jobId });
    // No results yet: the ticket that reads them decides what they hold.
    return { job_id: jobId } as Awaited<ReturnType<SarvamService["jobResults"]>>;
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

const fakeDatabase: DatabaseService = {
  ...createFakeService("database"),
  async takeRateLimit({ key, limit, windowSeconds }: RateLimit) {
    const failure = state.failures.get("database");
    if (failure) throw failure;
    const now = Date.now();
    const held = (state.rateLimits.get(key) ?? []).filter((expiresAt) => expiresAt > now);
    const allowed = held.length < limit;
    state.rateLimits.set(key, allowed ? [...held, now + windowSeconds * 1_000] : held);
    return allowed ? { allowed } : { allowed, retryAfterMs: Math.min(...held) - now };
  },
};

export const fakeServices: Services = {
  sarvam: fakeSarvam,
  database: fakeDatabase,
  storage: createFakeService("storage"),
};

/** Controls for tests: what each fake should do next. */
export const fakes = {
  /** Every request the fake Sarvam has received, oldest first. */
  sarvamCalls(): readonly SarvamCall[] {
    return [...state.sarvamCalls];
  },
  fail(name: ServiceName, error: Error = new Error(`fake ${name} is down`)) {
    state.failures.set(name, error);
  },
  /** The next calls of one operation fail with these, one each, in order. */
  sarvamFail(operation: SarvamOperation, ...errors: Error[]) {
    state.sarvamFailures.set(operation, errors);
  },
  /** The service accepts the call and never answers. */
  hang(name: ServiceName) {
    state.hanging.add(name);
  },
  reset() {
    state.failures.clear();
    state.hanging.clear();
    state.sarvamCalls.length = 0;
    state.sarvamFailures.clear();
    state.rateLimits.clear();
  },
};
