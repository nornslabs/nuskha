import { MODELS, type Setup } from "./ask-model";
import { withOnlySarvamReal } from "./services";
import { runTiming } from "./timing";
import { runToolChoice } from "./tool-choice";

const USAGE = [
  "Usage: pnpm eval:agent tools <required|auto> <max tokens>",
  "       pnpm eval:agent timing <model> <off|low> <required|auto> <max tokens> <repeats>",
].join("\n");

function readCount(value: string | undefined): number {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1) throw new Error(USAGE);
  return count;
}

function readShared([toolChoice, maxTokens]: string[]): Pick<Setup, "toolChoice" | "maxTokens"> {
  if (toolChoice !== "required" && toolChoice !== "auto") throw new Error(USAGE);
  return { toolChoice, maxTokens: readCount(maxTokens) };
}

function readTiming([model, reasoning, toolChoice, maxTokens, repeats]: string[]): { setup: Setup; repeats: number } {
  const known = MODELS.find((each) => each === model);
  if (!known || (reasoning !== "off" && reasoning !== "low")) throw new Error(USAGE);
  return {
    setup: { model: known, reasoning, ...readShared([toolChoice, maxTokens]) },
    repeats: readCount(repeats),
  };
}

/** Runs the named measurement and gives its report. */
export async function runAgentEvaluation([command, ...rest]: string[]): Promise<string> {
  if (!process.env.SARVAM_API_KEY) throw new Error("SARVAM_API_KEY is not set");
  if (command === "tools") {
    const shared = readShared(rest);
    return withOnlySarvamReal(() => runToolChoice(shared));
  }
  if (command !== "timing") throw new Error(USAGE);
  const { setup, repeats } = readTiming(rest);
  return withOnlySarvamReal(() => runTiming(setup, repeats));
}
