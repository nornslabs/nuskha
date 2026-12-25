import { readFile } from "node:fs/promises";
import ffmpegPath from "ffmpeg-static";
import { isAuthorised, runJoinTrial } from "../join.mjs";

export default async function handler(request, response) {
  if (!isAuthorised(request.headers["x-trial-token"], process.env.TRIAL_TOKEN)) {
    response.status(404).end();
    return;
  }
  const clips = await Promise.all(
    ["a.mp3", "b.mp3"].map((name) => readFile(new URL(`../clips/${name}`, import.meta.url))),
  );
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await runJoinTrial({ ffmpegPath, clips }));
}
