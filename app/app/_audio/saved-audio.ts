// The audio kept with a saved prescription: what is kept, and recording it.
import { deleteClips, readClip, writeClip, type KeptClip } from "@/lib/saved/clip-store";
import { getSavedPrescription } from "@/lib/saved/device-store";
import { fetchSpeech, wait, type Explanation, type Scan, type SpeechClip } from "../_components/scan-api";

/** The parts of an explanation that are spoken, or name what is. */
export type Spoken = Pick<Explanation, "language" | "summary" | "safetyLine" | "medicines">;

export const clipKey = (clip: SpeechClip) => (typeof clip === "string" ? clip : `medicine-${clip.index}`);

function textOf(spoken: Spoken, clip: SpeechClip): string {
  if (clip === "summary") return spoken.summary;
  if (clip === "safety") return spoken.safetyLine;
  return spoken.medicines[clip.index]?.spokenSentence ?? "";
}

/** Still saved, in the language the audio is in. */
function isSaved(id: string, spoken: Spoken): boolean {
  const item = getSavedPrescription(id);
  return item !== null && !item.outdated && item.language === spoken.language;
}

/** The device's audio for this clip, when it says what is on screen now. */
export async function keptClip(id: string, spoken: Spoken, clip: SpeechClip): Promise<KeptClip | null> {
  const kept = await readClip(id, clipKey(clip));
  return kept && kept.language === spoken.language && kept.text === textOf(spoken, clip) ? kept : null;
}

export async function keepClip(
  id: string,
  spoken: Spoken,
  clip: SpeechClip,
  pace: number,
  audio: Blob,
): Promise<void> {
  const value = { language: spoken.language, text: textOf(spoken, clip), pace, audio };
  await writeClip(id, clipKey(clip), value, () => isSaved(id, spoken));
}

/** Every clip of a prescription, in the order they are heard: it ends with the safety line (S6). */
export const clipNames = (spoken: Pick<Spoken, "medicines">): SpeechClip[] => [
  "summary",
  ...spoken.medicines.map((_, index): SpeechClip => ({ kind: "medicine", index })),
  "safety",
];

/** The prescriptions being recorded now, so that none is asked for twice over. */
const recording = new Set<string>();

export type Pacing = {
  /** Waited after each clip asked for. */
  gapMs?: number;
  /** Ends at the first clip that cannot be had, rather than trying the rest. */
  stopOnFailure?: boolean;
};

async function recordClips(scan: Scan, spoken: Spoken, pace: number, summary: Blob | null, pacing: Pacing) {
  // Audio from before the language was changed goes, whether or not it is replaced.
  const first = await readClip(scan.id, clipKey("summary"));
  if (first && first.language !== spoken.language) await deleteClips(scan.id);

  const wanted = () => isSaved(scan.id, spoken);
  // One at a time, to stay inside what one visitor may ask for.
  for (const clip of clipNames(spoken)) {
    if (!wanted()) return;
    if (await keptClip(scan.id, spoken, clip)) continue;
    let audio = clip === "summary" ? summary : null;
    if (!audio) {
      let failed = false;
      audio = await fetchSpeech(scan, clip, pace, wanted).catch((error: unknown) => {
        console.warn("Audio not fetched to be kept:", scan.id, clipKey(clip), error);
        failed = true;
        return null;
      });
      if (pacing.gapMs) await wait(pacing.gapMs);
      if (failed && pacing.stopOnFailure) return;
    }
    if (audio) await keepClip(scan.id, spoken, clip, pace, audio);
  }
}

/**
 * Records every clip of a saved prescription that the device does not have yet,
 * at `pace`; `summary` is one already in hand. A clip that cannot be had is left
 * for Play, or for a later time, to ask for.
 */
export async function keepAudio(
  scan: Scan,
  spoken: Spoken,
  pace: number,
  summary: Blob | null,
  pacing: Pacing = {},
): Promise<void> {
  const key = `${scan.id}:${spoken.language}`;
  if (recording.has(key)) return;
  recording.add(key);
  try {
    await recordClips(scan, spoken, pace, summary, pacing);
  } finally {
    recording.delete(key);
  }
}
