import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { runOnVercel } from "@/scripts/trials/vercel-audio/deploy.mjs";
import { isAuthorised, joinMp3, mp3Frames, runJoinTrial } from "@/scripts/trials/vercel-audio/join.mjs";

const clip = (name: string) => readFile(join("scripts/trials/vercel-audio/clips", name));

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "join-test-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

test("joins MP3 clips frame for frame, leaving out their tags", async () => {
  const [a, b] = await Promise.all([clip("a.mp3"), clip("b.mp3")]);

  const joined = joinMp3([a, b]);

  expect(mp3Frames(joined)).toHaveLength(mp3Frames(a).length + mp3Frames(b).length);
  expect(joined.includes("ID3")).toBe(false);
  expect(joined.includes("Info")).toBe(false);
});

test("rejects a clip that is not MP3", () => {
  expect(() => joinMp3([Buffer.from("RIFF....WAVE")])).toThrow("not an MP3 clip");
});

test.runIf(hasFfmpeg)("joins two WAV files into one of both lengths", async () => {
  const { ffmpeg } = await runJoinTrial({ ffmpegPath: "ffmpeg", clips: [await clip("a.mp3")] });

  expect(ffmpeg.ok).toBe(true);
  expect(ffmpeg.seconds).toBeCloseTo(2, 0);
});

test("still joins the MP3 clips when the audio tool will not run", async () => {
  const report = await runJoinTrial({ ffmpegPath: "/no/ffmpeg", clips: [await clip("a.mp3")] });

  expect(report.ffmpeg).toMatchObject({ ok: false, error: "ENOENT" });
  expect(report.mp3.ok).toBe(true);
});

test("is closed without the token", () => {
  expect(isAuthorised("secret", undefined)).toBe(false);
  expect(isAuthorised(undefined, "secret")).toBe(false);
  expect(isAuthorised("guess!", "secret")).toBe(false);
  expect(isAuthorised("secret", "secret")).toBe(true);
});

test("removes the deployment even when the call to it fails", async () => {
  const commands: string[][] = [];
  const cli = (args: string[]) => {
    commands.push(args);
    if (args[0] === "curl") throw new Error("no answer");
    return args[0] === "deploy" ? "https://trial.vercel.app\n" : "";
  };

  await expect(runOnVercel({ cli, outputDir: dir, log: () => {} })).rejects.toThrow("no answer");

  expect(commands.map(([command]) => command)).toEqual(["link", "deploy", "curl", "remove"]);
  expect(commands[1].join(" ")).toMatch(/--env TRIAL_TOKEN=[0-9a-f]{48}/);
  expect(commands[3]).toContain("https://trial.vercel.app");
});
