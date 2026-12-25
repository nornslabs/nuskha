import type { ServiceName, Services } from "@/lib/services/types";

const createState = () => ({
  failures: new Map<ServiceName, Error>(),
  hanging: new Set<ServiceName>(),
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

export const fakeServices: Services = {
  sarvam: createFakeService("sarvam"),
  database: createFakeService("database"),
  storage: createFakeService("storage"),
};

/** Controls for tests: what each fake should do next. */
export const fakes = {
  fail(name: ServiceName, error: Error = new Error(`fake ${name} is down`)) {
    state.failures.set(name, error);
  },
  /** The service accepts the call and never answers. */
  hang(name: ServiceName) {
    state.hanging.add(name);
  },
  reset() {
    state.failures.clear();
    state.hanging.clear();
  },
};
