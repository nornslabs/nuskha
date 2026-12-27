import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const DEFAULT_DIR = ".cache/eval/agent";

/**
 * Raw replies. Everything in them is about a made-up prescription. The default folder
 * is gitignored; one named in `EVAL_OUTPUT_DIR` is only if git is told to ignore it.
 */
export async function writeRaw(name: string, value: unknown): Promise<void> {
  const dir = process.env.EVAL_OUTPUT_DIR ?? DEFAULT_DIR;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, name), `${JSON.stringify(value, null, 2)}\n`);
}
