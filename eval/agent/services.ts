import { fakeServices } from "@/lib/fakes";
import type { Prescription } from "@/lib/records";
import { realServices } from "@/lib/services/real";
import type { CallOptions, SarvamService } from "@/lib/services/types";
import { CURRENT } from "./prescriptions";

export type SarvamStep = { operation: string; ms: number; ok: boolean };
export const EVAL_USER = "eval-user";

let steps: readonly SarvamStep[] = [];

/** The Sarvam requests made since the last time this was asked. */
export function takeSteps(): readonly SarvamStep[] {
  const taken = steps;
  steps = [];
  return taken;
}

function timed<Request, Reply>(
  operation: string,
  send: (request: Request, options: CallOptions) => Promise<Reply>,
): (request: Request, options: CallOptions) => Promise<Reply> {
  return async (request, options) => {
    const started = performance.now();
    const note = (ok: boolean) => {
      steps = [...steps, { operation, ms: performance.now() - started, ok }];
    };
    try {
      const reply = await send(request, options);
      note(true);
      return reply;
    } catch (error) {
      note(false);
      throw error;
    }
  };
}

function timedSarvam(): SarvamService {
  const real = realServices.sarvam;
  return {
    ...real,
    chat: timed("chat", real.chat),
    speak: timed("speak", real.speak),
    translate: timed("translate", real.translate),
    identifyLanguage: timed("identifyLanguage", real.identifyLanguage),
  };
}

/**
 * Does the work with the real Sarvam and the database in memory. The V1 answer code
 * then runs unchanged, reads the made-up prescription and saves its turns nowhere.
 *
 * `getServices` gives out either every real service or every fake one, so the only way
 * to mix them is to change the shared fakes. They are put back when the work ends.
 */
export async function withOnlySarvamReal<T>(work: () => Promise<T>): Promise<T> {
  const { sarvam } = fakeServices;
  const { NUSKHA_FAKES } = process.env;
  fakeServices.sarvam = timedSarvam();
  process.env.NUSKHA_FAKES = "1";
  try {
    await fakeServices.database.savePrescription(prescription());
    return await work();
  } finally {
    fakeServices.sarvam = sarvam;
    // Assigning undefined would set the text "undefined".
    if (NUSKHA_FAKES === undefined) delete process.env.NUSKHA_FAKES;
    else process.env.NUSKHA_FAKES = NUSKHA_FAKES;
  }
}

function prescription(): Prescription {
  return {
    id: CURRENT.id,
    createdAt: `${CURRENT.date}T00:00:00.000Z`,
    secretHash: "",
    person: CURRENT.person,
    language: "en-IN",
    status: "ready",
    medicines: CURRENT.medicines,
    summary: null,
    explanationSummary: null,
    safetyLine: null,
    notSurePrescription: false,
    photoPath: null,
    userId: EVAL_USER,
  };
}
