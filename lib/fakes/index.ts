import type { ServiceName, Services } from "@/lib/services/types";
import { fakeDatabase } from "./database";
import { resetState, respond, state } from "./state";
import { fakeStorage } from "./storage";

const createFakeService = (name: ServiceName) => ({ ping: () => respond(name) });

export const fakeServices: Services = {
  sarvam: createFakeService("sarvam"),
  database: fakeDatabase,
  storage: fakeStorage,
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
  /** Forgets failures and everything saved. */
  reset: resetState,
};
