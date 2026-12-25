// The evaluation (R10.1): `pnpm eval`. Spends Sarvam credits. See eval/README.md.
import { runEvaluation } from "./command";

const context = {
  dir: "samples/eval",
  outputDir: ".cache/eval",
  log: (line: string) => console.log(line),
  pollMs: 2_000,
};

runEvaluation(process.argv.slice(2), context).then(
  (passed) => {
    process.exitCode = passed ? 0 : 1;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : "evaluation failed");
    process.exitCode = 1;
  },
);
