import { listen } from "@/lib/sarvam/calls";
import { timed, type TrialContext } from "./context";
import { findSample, RECORDING_TYPES, writeOutput } from "./files";

export async function transcribeRecording({ samplesDir, outputDir, log }: TrialContext): Promise<void> {
  const recording = await findSample(samplesDir, RECORDING_TYPES);
  const { result, ms } = await timed(() => listen({ file: recording, language_code: "unknown" }));
  // What was said may name medicines, so it goes to the file and not the terminal.
  const path = await writeOutput(outputDir, "listen.json", JSON.stringify(result, null, 2));
  log(
    `listen: ${ms}ms, language ${result.language_code ?? "not reported"}, ` +
      `${result.transcript.length} characters, saved to ${path}`,
  );
  if (!result.transcript.trim()) throw new Error("the transcript is empty");
}
