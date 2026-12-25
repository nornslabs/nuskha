import { SarvamBusyError, SarvamError } from "@/lib/sarvam/calls";

export type TrialContext = {
  samplesDir: string;
  outputDir: string;
  /** Printed to the terminal and copied into docs/trials.md: never content from a paper. */
  log(line: string): void;
};

export async function timed<T>(work: () => Promise<T>): Promise<{ result: T; ms: number }> {
  const startedAt = performance.now();
  const result = await work();
  return { result, ms: Math.round(performance.now() - startedAt) };
}

/** Safe to print: Sarvam failures carry codes only. */
export function describeError(error: unknown): string {
  if (error instanceof SarvamError || error instanceof SarvamBusyError) return error.message;
  return error instanceof Error ? error.message : "unknown error";
}
