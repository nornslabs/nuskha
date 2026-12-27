import { errorCode } from "@/lib/errors";
import { askSection } from "./ask";
import { gateSection } from "./gate";
import { readingSection } from "./reading";
import type { EvalContext, EvalSection } from "./section";
import { speedSection } from "./speed";

/** The tables of the command, in the order they are printed. */
const SECTIONS: Record<string, EvalSection> = {
  reading: readingSection,
  gate: gateSection,
  speed: speedSection,
  ask: askSection,
};

/** Prints the named tables, or all. One failing does not stop the rest. */
export async function runEvaluation(names: string[], context: EvalContext): Promise<boolean> {
  // With fakes the numbers would look real and mean nothing (R10.2).
  if (process.env.NUSKHA_FAKES === "1") throw new Error("unset NUSKHA_FAKES: the evaluation needs the real services");
  const unknown = names.filter((name) => !Object.hasOwn(SECTIONS, name));
  if (unknown.length > 0) {
    throw new Error(`unknown table ${unknown.join(", ")}: choose from ${Object.keys(SECTIONS).join(", ")}`);
  }

  let passed = true;
  for (const name of names.length > 0 ? names : Object.keys(SECTIONS)) {
    try {
      const missing = SECTIONS[name].needs.filter((setting) => !process.env[setting]);
      if (missing.length > 0) throw new Error(`set ${missing.join(", ")} in .env.local`);
      context.log(await SECTIONS[name].run(context));
    } catch (error) {
      passed = false;
      context.log(`${name}: FAILED: ${error instanceof Error ? error.message : errorCode(error)}`);
    }
  }
  return passed;
}
