// Which model runs the V2 agent, and how fast: `pnpm eval:agent`. Spends Sarvam credits. See eval/README.md.
import { MODELS, type Setup } from "./ask-model";
import { onlySarvamIsReal } from "./services";
import { runTiming } from "./timing";
import { runToolChoice } from "./tool-choice";

const USAGE = "Usage: pnpm eval:agent tools | timing <model> <off|low> <repeats>";

function readSetup(model: string | undefined, reasoning: string | undefined): Setup {
  const known = MODELS.find((each) => each === model);
  if (!known || (reasoning !== "off" && reasoning !== "low")) throw new Error(USAGE);
  return { model: known, reasoning };
}

async function main([command, model, reasoning, count]: string[]): Promise<string> {
  if (!process.env.SARVAM_API_KEY) throw new Error("SARVAM_API_KEY is not set");
  if (command === "tools") {
    await onlySarvamIsReal();
    return runToolChoice();
  }
  const repeats = Number(count);
  if (command !== "timing" || !Number.isInteger(repeats) || repeats < 1) throw new Error(USAGE);
  const setup = readSetup(model, reasoning);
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
