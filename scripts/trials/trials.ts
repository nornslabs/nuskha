import { describeError, type TrialContext } from "./context";
import { gateAndRead } from "./gate-read";
import { transcribeRecording } from "./listen";
import { speakAllLanguages } from "./speak";

type Trial = { run: (context: TrialContext) => Promise<void>; needs: string[] };

const TRIALS: Record<string, Trial> = {
  // Gate and read take a slot from the rate limiter, which lives in the database.
  "gate-read": { run: gateAndRead, needs: ["SARVAM_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"] },
  speak: { run: speakAllLanguages, needs: ["SARVAM_API_KEY"] },
  listen: { run: transcribeRecording, needs: ["SARVAM_API_KEY"] },
};

/** Runs the named trials, or all. One failing does not stop the rest. */
export async function runTrials(names: string[], context: TrialContext): Promise<boolean> {
  // With fakes the numbers would look real and mean nothing.
  if (process.env.NUSKHA_FAKES === "1") throw new Error("unset NUSKHA_FAKES: trials need the real services");
  const unknown = names.filter((name) => !Object.hasOwn(TRIALS, name));
  if (unknown.length > 0) {
    throw new Error(`unknown trial ${unknown.join(", ")}: choose from ${Object.keys(TRIALS).join(", ")}`);
  }

  let passed = true;
  for (const name of names.length > 0 ? names : Object.keys(TRIALS)) {
    try {
      const missing = TRIALS[name].needs.filter((setting) => !process.env[setting]);
      if (missing.length > 0) throw new Error(`set ${missing.join(", ")} in .env.local`);
      await TRIALS[name].run(context);
    } catch (error) {
      passed = false;
      context.log(`${name}: FAILED: ${describeError(error)}`);
    }
  }
  return passed;
}
