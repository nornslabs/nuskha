import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import type { UploadFile } from "@/lib/services/types";

/** Gitignored (P6): anything that may hold prescription content goes here only. */
export const OUTPUT_DIR = ".cache/trials";

export const PHOTO_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

export const RECORDING_TYPES: Record<string, string> = {
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
};

/** Writes under `outputDir` and returns the path written. */
export async function writeOutput(outputDir: string, name: string, data: Uint8Array | string): Promise<string> {
  const path = join(outputDir, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
  return path;
}

/** The one file in `samplesDir` of these types. */
export async function findSample(samplesDir: string, types: Record<string, string>): Promise<UploadFile> {
  const wanted = Object.keys(types).join(" ");
  const names = await readdir(samplesDir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const matches = names.filter((name) => Object.hasOwn(types, extname(name).toLowerCase()));
  if (matches.length !== 1) {
    throw new Error(`expected one file in ${samplesDir}/ ending in ${wanted}, found ${matches.length}`);
  }
  const extension = extname(matches[0]).toLowerCase();
  return {
    data: await readFile(join(samplesDir, matches[0])),
    // The real name may identify the patient, so it is not sent.
    filename: `sample${extension}`,
    contentType: types[extension],
  };
}
