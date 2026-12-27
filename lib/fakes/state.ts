import type { CallAttemptRecord, CallConsentRecord, ReminderRecord } from "@/lib/calls/types";
import type { Message, Prescription, ShareLink } from "@/lib/records";
import type { ScanPageRecord, ScanWorkflowRecord } from "@/lib/scan/types";
import type { SessionUser } from "@/lib/auth/session";
import type {
  ConversationRecord,
  MedicineInfoRecord,
  MemoryEpisodeRecord,
  MemoryFactRecord,
  SarvamService,
  ScanTurnRecord,
  ServiceName,
  UserPrefsRecord,
} from "@/lib/services/types";

export type SarvamOperation = Exclude<keyof SarvamService, "ping">;
export type SarvamCall = { operation: SarvamOperation; request: Record<string, unknown> };

/** The part of a label the fake searches by. */
export type MedicineLabel = { openfda: { generic_name: string[]; substance_name?: string[]; route?: string[] } } & Record<string, unknown>;

const createState = () => ({
  failures: new Map<ServiceName, Error>(),
  hanging: new Set<ServiceName>(),
  serviceWaiters: new Map<ServiceName, Array<() => void>>(),
  sarvamCalls: [] as SarvamCall[],
  sarvamFailures: new Map<SarvamOperation, Error[]>(),
  sarvamJobStatuses: new Map<string, string>(),
  sarvamJobResults: new Map<string, unknown>(),
  sarvamChatResponses: [] as unknown[],
  sarvamTranscribeResponses: [] as Array<{ transcript: string; language_code?: string }>,
  /** What the fake translator says for each phrase. Any other comes back as it was. */
  translations: new Map<string, string>(),
  /** Labels as openFDA sends them, every field included. */
  medicineLabels: [] as MedicineLabel[],
  medicineLabelRequests: [] as string[][],
  medicineLabelFailure: new Map<"current", Error>(),
  medicineInfo: new Map<string, MedicineInfoRecord>(),
  // Rate limit key to the times its slots expire.
  rateLimits: new Map<string, number[]>(),
  prescriptions: new Map<string, Prescription>(),
  /** User to the time everything of theirs was deleted up to. */
  deletedEverything: new Map<string, number>(),
  /** Scans whose deleting has started. */
  deleting: new Set<string>(),
  // When each prescription's person was chosen, in milliseconds.
  personChosenAt: new Map<string, number>(),
  messages: new Map<string, Message[]>(),
  shareLinks: new Map<string, ShareLink>(),
  scanWorkflows: new Map<string, ScanWorkflowRecord>(),
  scanPages: new Map<string, ScanPageRecord[]>(),
  scanLeases: new Map<string, { token: string; expiresAt: number }>(),
  speechCache: new Map<string, { path: string; token: string | null; expiresAt: number; ready: boolean }>(),
  files: new Map<string, { data: Uint8Array<ArrayBuffer>; contentType: string }>(),
  callConsents: new Map<string, CallConsentRecord>(),
  callAttempts: new Map<string, CallAttemptRecord>(),
  dailyFamilyAlerts: new Set<string>(),
  reminders: new Map<string, ReminderRecord>(),
  scanTurns: new Map<string, ScanTurnRecord[]>(),
  conversations: new Map<string, ConversationRecord>(),
  prefs: new Map<string, UserPrefsRecord>(),
  memoryFacts: new Map<string, MemoryFactRecord>(),
  memoryEpisodes: new Map<string, MemoryEpisodeRecord>(),
  authUser: new Map<"current", SessionUser | null>(),
});

// Held on globalThis because a production Next server may load this module once
// per route bundle, and every route has to see the same fake.
const globals = globalThis as { nuskhaFakes?: ReturnType<typeof createState> };
export const state = (globals.nuskhaFakes ??= createState());

export function resetState() {
  Object.values(state).forEach((store) => {
    if (Array.isArray(store)) store.length = 0;
    else store.clear();
  });
}

/** Behaves as the test asked this service to: answers, fails or hangs. */
export async function respond(name: ServiceName): Promise<void> {
  if (state.hanging.has(name)) {
    await new Promise<void>((resolve) => {
      state.serviceWaiters.set(name, [...(state.serviceWaiters.get(name) ?? []), resolve]);
    });
  }
  const failure = state.failures.get(name);
  if (failure) throw failure;
}
