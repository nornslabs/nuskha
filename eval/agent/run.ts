// Which model runs the V2 agent, and how fast: `pnpm eval:agent`. Spends Sarvam credits. See eval/README.md.
import { MODELS, type Setup, type ToolChoice } from "./ask-model";
import { onlySarvamIsReal } from "./services";
import { runTiming } from "./timing";
import { runToolChoice } from "./tool-choice";

const USAGE = "Usage: pnpm eval:agent tools <required|auto> | timing <model> <off|low> <required|auto> <repeats>";

const isToolChoice = (value: string | undefined): value is ToolChoice => value === "required" || value === "auto";

function readSetup([model, reasoning, toolChoice]: string[]): Setup {
  const known = MODELS.find((each) => each === model);
  if (!known || (reasoning !== "off" && reasoning !== "low") || !isToolChoice(toolChoice)) throw new Error(USAGE);
  return { model: known, reasoning, toolChoice };
}

async function main([command, ...rest]: string[]): Promise<string> {
  if (!process.env.SARVAM_API_KEY) throw new Error("SARVAM_API_KEY is not set");
  if (command === "tools") {
    const [toolChoice] = rest;
    if (!isToolChoice(toolChoice)) throw new Error(USAGE);
    await onlySarvamIsReal();
    return runToolChoice(toolChoice);
  }
  const repeats = Number(rest[3]);
  if (command !== "timing" || !Number.isInteger(repeats) || repeats < 1) throw new Error(USAGE);
  const setup = readSetup(rest);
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
