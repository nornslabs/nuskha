// The audio kept with a saved prescription: what is kept, and recording it.
import { deleteClips, readClip, writeClip, type KeptClip } from "@/lib/saved/clip-store";
import { getSavedPrescription } from "@/lib/saved/device-store";
import { fetchSpeech, type Explanation, type Scan, type SpeechClip } from "../_components/scan-api";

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

/**
 * Records every clip of a saved prescription that the device does not have yet,
 * at `pace`; `summary` is one already in hand. A clip that cannot be had is left
 * for Play to ask for.
 */
export async function keepAudio(scan: Scan, spoken: Spoken, pace: number, summary: Blob | null): Promise<void> {
  const clips: SpeechClip[] = [
    "summary",
    ...spoken.medicines.map((_, index): SpeechClip => ({ kind: "medicine", index })),
    "safety",
  ];
  // Audio from before the language was changed goes, whether or not it is replaced.
  const first = await readClip(scan.id, clipKey("summary"));
  if (first && first.language !== spoken.language) await deleteClips(scan.id);

  const wanted = () => isSaved(scan.id, spoken);
  // One at a time, to stay inside what one visitor may ask for.
  for (const clip of clips) {
    if (!wanted()) return;
    if (await keptClip(scan.id, spoken, clip)) continue;
    const inHand = clip === "summary" ? summary : null;
    const audio = inHand ?? (await fetchSpeech(scan, clip, pace, wanted).catch(() => null));
    if (audio) await keepClip(scan.id, spoken, clip, pace, audio);
  }
}
