import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * Concatenates WAV clips and encodes one mono 64 kbps M4A for family sharing (R7.14).
 * Throws when `ffmpeg` is unavailable or fails so callers can fall back to separate clips (R7.15).
 */
export async function stitch(
  wavFiles: Buffer[],
  options: { ffmpegPath?: string } = {},
): Promise<Buffer> {
  if (wavFiles.length === 0) {
    throw new Error("stitch: at least one WAV clip is required");
  }

  const ffmpeg = options.ffmpegPath ?? process.env.FFMPEG_PATH ?? "ffmpeg";
  const dir = await mkdtemp(join(tmpdir(), "nuskha-stitch-"));

  try {
    const inputPaths: string[] = [];
    for (let index = 0; index < wavFiles.length; index++) {
      const filePath = join(dir, `clip-${index}.wav`);
      await writeFile(filePath, wavFiles[index]);
      inputPaths.push(filePath);
    }

    const listPath = join(dir, "inputs.txt");
    const listBody = inputPaths.map((p) => `file '${p.replaceAll("'", "'\\''")}'`).join("\n");
    await writeFile(listPath, listBody, "utf8");

    const outputPath = join(dir, "nuskha-prescription.m4a");
    await execFileAsync(ffmpeg, [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      listPath,
      "-ac",
      "1",
      "-c:a",
      "aac",
      "-b:a",
      "64k",
      "-movflags",
      "+faststart",
      outputPath,
    ]);

    return await readFile(outputPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
