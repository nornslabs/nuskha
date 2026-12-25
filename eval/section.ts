export type EvalContext = {
  /** The test photos and `labels.json`, on this machine only (P6). */
  dir: string;
  /** Gitignored: anything that quotes a paper is written here only. */
  outputDir: string;
  /** Printed to the terminal and pasted into the README: never content from a paper. */
  log(line: string): void;
  /** The wait between two polls of a scan. */
  pollMs: number;
};

/** One table of the evaluation command. */
export type EvalSection = {
  /** Settings the real services need for it. */
  needs: readonly string[];
  /** Resolves to the table, in Markdown. */
  run(context: EvalContext): Promise<string>;
};
