// Which model runs the V2 agent, and how fast: `pnpm eval:agent`. Spends Sarvam credits. See eval/README.md.
import { MODELS, type Setup } from "./ask-model";
import { onlySarvamIsReal } from "./services";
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

function readSetup([model, reasoning, ...shared]: string[]): Setup {
  const known = MODELS.find((each) => each === model);
  if (!known || (reasoning !== "off" && reasoning !== "low")) throw new Error(USAGE);
  return { model: known, reasoning, ...readShared(shared) };
}

async function main([command, ...rest]: string[]): Promise<string> {
  if (!process.env.SARVAM_API_KEY) throw new Error("SARVAM_API_KEY is not set");
  if (command === "tools") {
    const shared = readShared(rest);
    await onlySarvamIsReal();
    return runToolChoice(shared);
  }
  if (command !== "timing") throw new Error(USAGE);
  const setup = readSetup(rest);
  const repeats = readCount(rest[4]);
  await onlySarvamIsReal();
  return runTiming(setup, repeats);
}

main(process.argv.slice(2)).then(
  (table) => console.log(table),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : "evaluation failed");
    process.exitCode = 1;
  },
);
