// Remakes the error screens' recordings (R3.16): `pnpm audio:errors`.
// Sends Sarvam only the fixed sentences in lib/error-speech.ts. Needs ffmpeg.
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ERROR_KINDS, ERROR_SPEECH, errorClipPath } from "@/lib/error-speech";
import type { Language } from "@/lib/records";
import { speak } from "@/lib/sarvam/calls";
import type { SpeakRequest } from "@/lib/services/types";
import { VOICE_BY_LANGUAGE } from "@/lib/voices";

const PUBLIC = join(__dirname, "../../public");
const SAMPLE_RATE = 22_050;

/** Sarvam sends 128 kbps. 32 is plenty for speech and keeps the repo small. */
function shrink(mp3: Buffer): Buffer {
  const args = ["-v", "error", "-i", "pipe:0", "-ac", "1", "-b:a", "32k", "-map_metadata", "-1", "-f", "mp3", "pipe:1"];
  return execFileSync("ffmpeg", args, { input: mp3, maxBuffer: 4 * 1024 * 1024 });
}

async function record(language: Language, text: string): Promise<Buffer> {
  const result = await speak({
    text,
    language_code: language,
    // The Malayalam and Odia voices are newer than the SDK's list of names.
    speaker: VOICE_BY_LANGUAGE[language] as SpeakRequest["speaker"],
    output_audio_codec: "mp3",
    speech_sample_rate: SAMPLE_RATE,
  });
  const audio = Buffer.from(result.audios[0] ?? "", "base64");
  if (audio.length === 0) throw new Error(`no audio for ${language}`);
  return shrink(audio);
}

async function main() {
  if (process.env.NUSKHA_FAKES === "1") throw new Error("unset NUSKHA_FAKES: fake audio must not be recorded");
  for (const language of Object.keys(VOICE_BY_LANGUAGE) as Language[]) {
    for (const kind of ERROR_KINDS) {
      const path = join(PUBLIC, errorClipPath(kind, language));
      const audio = await record(language, ERROR_SPEECH[language][kind]);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, audio);
      console.log(`${kind} ${language}: ${audio.length} bytes`);
    }
  }
  // What was said, so a test can tell when a sentence has changed since.
  await writeFile(join(PUBLIC, "audio/errors/recorded.json"), `${JSON.stringify(ERROR_SPEECH, null, 2)}\n`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "recording failed");
  process.exitCode = 1;
});
