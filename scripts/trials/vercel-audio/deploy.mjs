// Deploys this folder as its own throwaway Vercel project, calls it once, saves
// what came back and removes the deployment. Nothing is added to the app.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PROJECT = "nuskha-audio-trial";
const CLI = "vercel@69";
const OUTPUT_DIR = ".cache/trials/join";

/** Only stdout is captured, so the CLI's own prompts and progress stay visible. */
function vercel(args, cwd) {
  return execFileSync("npx", ["--yes", CLI, ...args], {
    cwd,
    encoding: "utf8",
    stdio: ["inherit", "pipe", "inherit"],
  });
}

export async function runOnVercel({ cli = vercel, outputDir = OUTPUT_DIR, keep = false, log = console.log } = {}) {
  const staging = await mkdtemp(join(tmpdir(), "audio-trial-"));
  // The folder's name becomes the project's name.
  const project = join(staging, PROJECT);
  let url;
  try {
    await cp(fileURLToPath(new URL(".", import.meta.url)), project, { recursive: true });
    const token = randomBytes(24).toString("hex");
    cli(["link", "--yes"], project);
    url = cli(["deploy", "--yes", "--env", `TRIAL_TOKEN=${token}`], project).trim().split("\n").at(-1);

    const body = join(staging, "response.json");
    cli(
      ["curl", "/api/join", "--deployment", url, "--yes", "--",
        "--silent", "--show-error", "--fail", "--header", `x-trial-token: ${token}`, "--output", body],
      project,
    );
    return await save(JSON.parse(await readFile(body, "utf8")), outputDir, log);
  } finally {
    if (url && keep) log(`kept ${url}`);
    else if (url) remove(cli, url, project, log);
    await rm(staging, { recursive: true, force: true });
  }
}

function remove(cli, url, project, log) {
  try {
    cli(["remove", url, "--confirm-name", url], project);
  } catch {
    log(`could not remove ${url}: delete the ${PROJECT} project in the Vercel dashboard`);
  }
}

async function save(report, outputDir, log) {
  await mkdir(outputDir, { recursive: true });
  for (const [name, file] of [["ffmpeg", "joined.m4a"], ["mp3", "joined.mp3"]]) {
    const { base64, ...summary } = report[name];
    log(`join (${name}): ${JSON.stringify(summary)}`);
    if (base64) {
      await writeFile(join(outputDir, file), Buffer.from(base64, "base64"));
      log(`join (${name}): saved to ${join(outputDir, file)}`);
    }
  }
  return report.ffmpeg.ok || report.mp3.ok;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runOnVercel({ keep: process.env.KEEP === "1" }).then(
    (passed) => {
      process.exitCode = passed ? 0 : 1;
    },
    (error) => {
      // The command line holds the token, so only its exit status is shown.
      console.error(`trial failed${error.status ? ` (vercel exited ${error.status})` : `: ${error.code}`}`);
      process.exitCode = 1;
    },
  );
}
