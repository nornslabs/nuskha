// The audio-join trial itself. No dependencies, so that it can be tested here
// and deployed alone. All audio is synthetic tones.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { timingSafeEqual } from "node:crypto";

const run = promisify(execFile);
const SAMPLE_RATE = 22_050;

// MPEG audio layer III, by version bits.
const BITRATES = {
  3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const SAMPLE_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

function frameLength(data, at) {
  if (at + 4 > data.length || data[at] !== 0xff || (data[at + 1] & 0xe0) !== 0xe0) return 0;
  const version = (data[at + 1] >> 3) & 3;
  const layer = (data[at + 1] >> 1) & 3;
  if (version === 1 || layer !== 1) return 0;
  const bitrate = BITRATES[version === 3 ? 3 : 2][data[at + 2] >> 4];
  const rate = SAMPLE_RATES[version][(data[at + 2] >> 2) & 3];
  if (!bitrate || !rate) return 0;
  const padding = (data[at + 2] >> 1) & 1;
  return Math.floor(((version === 3 ? 144 : 72) * bitrate * 1000) / rate) + padding;
}

function id3Length(data) {
  if (data.length < 10 || data.toString("latin1", 0, 3) !== "ID3") return 0;
  return 10 + ((data[6] << 21) | (data[7] << 14) | (data[8] << 7) | data[9]);
}

/**
 * The audio frames of one MP3 file, without its tags or its Xing/Info frame,
 * which would tell a player that the joined file is only as long as the first.
 */
export function mp3Frames(data) {
  const frames = [];
  for (let at = id3Length(data), length = frameLength(data, at); length > 0; length = frameLength(data, at)) {
    frames.push(data.subarray(at, at + length));
    at += length;
  }
  const first = frames[0]?.toString("latin1", 0, 64) ?? "";
  return first.includes("Xing") || first.includes("Info") ? frames.slice(1) : frames;
}

/** The fallback: clips of the same sample rate, put end to end with no audio tool. */
export function joinMp3(clips) {
  return Buffer.concat(
    clips.flatMap((clip) => {
      const frames = mp3Frames(clip);
      if (frames.length === 0) throw new Error("not an MP3 clip");
      return frames;
    }),
  );
}

export function toneWav(hertz, seconds) {
  const samples = Math.round(SAMPLE_RATE * seconds);
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) {
    wav.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * hertz * i) / SAMPLE_RATE)), 44 + i * 2);
  }
  return wav;
}

/** Joins two WAV files into one M4A, and decodes it again to measure it. */
export async function joinWithFfmpeg(ffmpegPath, [first, second]) {
  const dir = await mkdtemp(join(tmpdir(), "join-"));
  try {
    const [a, b, out, pcm] = ["a.wav", "b.wav", "out.m4a", "out.pcm"].map((name) => join(dir, name));
    await writeFile(a, first);
    await writeFile(b, second);
    await run(ffmpegPath, ["-i", a, "-i", b, "-filter_complex", "concat=n=2:v=0:a=1", "-c:a", "aac", out]);
    await run(ffmpegPath, ["-i", out, "-f", "s16le", "-ac", "1", "-ar", "8000", pcm]);
    return { audio: await readFile(out), seconds: (await readFile(pcm)).length / 16_000 };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function attempt(work) {
  const startedAt = Date.now();
  try {
    const result = await work();
    return { ok: true, ms: Date.now() - startedAt, ...result };
  } catch (error) {
    // A spawn or exit code: enough to say why the tool will not run.
    return { ok: false, ms: Date.now() - startedAt, error: String(error.code ?? error.message) };
  }
}

/** Tries both ways, so one deployment answers the whole question. */
export async function runJoinTrial({ ffmpegPath, clips }) {
  const ffmpeg = await attempt(async () => {
    const { audio, seconds } = await joinWithFfmpeg(ffmpegPath, [toneWav(440, 1), toneWav(660, 1)]);
    return { seconds, bytes: audio.length, base64: audio.toString("base64") };
  });
  const mp3 = await attempt(async () => {
    const audio = joinMp3(clips);
    return { frames: mp3Frames(audio).length, bytes: audio.length, base64: audio.toString("base64") };
  });
  return { ffmpeg, mp3 };
}

/** Closed unless the deployment was given a token and the caller knows it. */
export function isAuthorised(given, expected) {
  if (!expected || typeof given !== "string") return false;
  const [a, b] = [Buffer.from(given), Buffer.from(expected)];
  return a.length === b.length && timingSafeEqual(a, b);
}
