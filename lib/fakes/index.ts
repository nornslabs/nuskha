import type { ServiceName, Services } from "@/lib/services/types";
import { fakeDatabase } from "./database";
import { fakeSarvam } from "./sarvam";
import { resetState, state, type SarvamCall, type SarvamOperation } from "./state";
import { fakeStorage } from "./storage";

export const fakeServices: Services = {
  sarvam: fakeSarvam,
  database: fakeDatabase,
  storage: fakeStorage,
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
  /** Forgets failures, calls and everything saved. */
  reset: resetState,
};
