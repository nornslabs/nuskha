import type { ServiceName, Services } from "@/lib/services/types";
import { fakeDatabase } from "./database";
import { fakeMedicineLabels } from "./medicine-labels";
import { fakeSarvam } from "./sarvam";
import { resetState, state, type MedicineLabel, type SarvamCall, type SarvamOperation } from "./state";
import { fakeStorage } from "./storage";

export const fakeServices: Services = {
  sarvam: fakeSarvam,
  database: fakeDatabase,
  storage: fakeStorage,
  medicineLabels: fakeMedicineLabels,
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
  sarvamJobStatus(jobId: string, status: string) {
    state.sarvamJobStatuses.set(jobId, status);
  },
  sarvamJobResult(jobId: string, result: unknown) {
    state.sarvamJobResults.set(jobId, result);
  },
  sarvamChatResponse(...responses: unknown[]) {
    state.sarvamChatResponses.push(...responses);
  },
  sarvamTranscribeResponse(...responses: Array<{ transcript: string; language_code?: string }>) {
    state.sarvamTranscribeResponses.push(...responses);
  },
  translations(phrases: Record<string, string>) {
    Object.entries(phrases).forEach(([phrase, translated]) => state.translations.set(phrase, translated));
  },
  /** Labels the source of medicine information holds. */
  medicineLabels(...labels: MedicineLabel[]) {
    state.medicineLabels.push(...labels);
  },
  /** The ingredients it was asked for, oldest first. */
  medicineLabelRequests(): readonly string[][] {
    return [...state.medicineLabelRequests];
  },
  medicineLabelsFail(error: Error | null) {
    if (error) state.medicineLabelFailure.set("current", error);
    else state.medicineLabelFailure.clear();
  },
  /** The service accepts the call and never answers. */
  hang(name: ServiceName) {
    state.hanging.add(name);
  },
  unhang(name: ServiceName) {
    state.hanging.delete(name);
    state.serviceWaiters.get(name)?.forEach((resolve) => resolve());
    state.serviceWaiters.delete(name);
  },
  /** Sets the fake session user for tests (pass null to simulate signed-out). */
  setUser(user: { id: string; email?: string | null } | null) {
    state.authUser.set("current", user ? { id: user.id, email: user.email ?? null } : null);
  },
  /** Forgets failures, calls and everything saved. */
  reset: resetState,
};
