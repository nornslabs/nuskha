import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Raw replies. Gitignored, and everything in them is about a made-up prescription. */
export async function writeRaw(name: string, value: unknown): Promise<void> {
  const dir = process.env.EVAL_OUTPUT_DIR ?? ".cache/eval/agent";
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, name), `${JSON.stringify(value, null, 2)}\n`);
}
