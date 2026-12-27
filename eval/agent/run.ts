// Which model runs the V2 agent, and how fast: `pnpm eval:agent`. Spends Sarvam credits. See eval/README.md.
import { runAgentEvaluation } from "./command";

runAgentEvaluation(process.argv.slice(2)).then(
  (table) => console.log(table),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : "evaluation failed");
    process.exitCode = 1;
  },
);
