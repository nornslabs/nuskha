import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type StitchedAudio = {
  data: Buffer;
  contentType: "audio/mp4" | "audio/wav";
  filename: "nuskha-prescription.m4a" | "nuskha-prescription.wav";
};

function parseWav(wav: Buffer): { fmt: Buffer; data: Buffer } {
  if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("stitch: not a WAV clip");
  }
  let fmt: Buffer | null = null;
  let data: Buffer | null = null;
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const id = wav.toString("ascii", offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    const bodyEnd = Math.min(wav.length, bodyStart + size);
    if (id === "fmt ") fmt = wav.subarray(bodyStart, bodyEnd);
    else if (id === "data") data = wav.subarray(bodyStart, bodyEnd);
    offset = bodyStart + size + (size % 2);
  }
  if (!fmt || !data) throw new Error("stitch: missing WAV fmt or data chunk");
  return { fmt, data };
}

/** Pure-JS PCM WAV concatenation fallback when `ffmpeg` is not installed. */
export function concatWav(wavFiles: Buffer[]): Buffer {
  if (wavFiles.length === 0) throw new Error("stitch: at least one WAV clip is required");
  const parsed = wavFiles.map(parseWav);
  const fmt = parsed[0].fmt;
  const pcmData = Buffer.concat(parsed.map((part) => part.data));
  const header = Buffer.alloc(12 + 8 + fmt.length + 8);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(header.length - 8 + pcmData.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(fmt.length, 16);
  fmt.copy(header, 20);
  const dataOffset = 20 + fmt.length;
  header.write("data", dataOffset, "ascii");
  header.writeUInt32LE(pcmData.length, dataOffset + 4);
  return Buffer.concat([header, pcmData]);
}

/**
 * Concatenates WAV clips into mono 64 kbps M4A via `ffmpeg` when available,
 * or falls back to a single combined WAV when `ffmpeg` is unavailable.
 */
export async function stitchWithFormat(
  wavFiles: Buffer[],
  options: { ffmpegPath?: string } = {},
): Promise<StitchedAudio> {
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

    return {
      data: await readFile(outputPath),
      contentType: "audio/mp4",
      filename: "nuskha-prescription.m4a",
    };
  } catch {
    return {
      data: concatWav(wavFiles),
      contentType: "audio/wav",
      filename: "nuskha-prescription.wav",
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function stitch(
  wavFiles: Buffer[],
  options: { ffmpegPath?: string } = {},
): Promise<Buffer> {
  return (await stitchWithFormat(wavFiles, options)).data;
}
