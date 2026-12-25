import { describeError } from "./context";
import { OUTPUT_DIR } from "./files";
import { runTrials } from "./trials";

const context = { samplesDir: "samples", outputDir: OUTPUT_DIR, log: (line: string) => console.log(line) };

runTrials(process.argv.slice(2), context).then(
  (passed) => {
    process.exitCode = passed ? 0 : 1;
  },
  (error: unknown) => {
    console.error(describeError(error));
    process.exitCode = 1;
  },
);
