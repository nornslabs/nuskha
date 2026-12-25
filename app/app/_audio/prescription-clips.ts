// The clips of one prescription: the summary, each medicine and the safety line.
import { fetchSpeech, type Scan, type SpeechClip } from "../_components/scan-api";
import { PACES, useSpeed } from "../_store/speed";
import { clipKey, keepClip, keptClip, type Spoken } from "./saved-audio";
import { silentClip } from "./silent-clip";
import type { Clip } from "./use-clip-player";

export { clipKey };

/**
 * The device's audio when it is at this speed, else the server's. Without the
 * server, the device's plays at the speed it was saved with.
 */
async function load(scan: Scan, spoken: Spoken, name: SpeechClip, pace: number, wanted: () => boolean) {
  const kept = await keptClip(scan.id, spoken, name);
  if (kept?.pace === pace) return kept.audio;
  try {
    const audio = await fetchSpeech(scan, name, pace, wanted);
    // Fills a gap left by a recording that did not finish.
    if (audio && !kept) void keepClip(scan.id, spoken, name, pace, audio);
    return audio;
  } catch (error) {
    if (kept) return kept.audio;
    throw error;
  }
}

/** At the chosen speed. `scan` is null for sample data, which has no server to speak it and plays silence. */
export function usePrescriptionClips(scan: Scan | null, spoken: Spoken) {
  const pace = PACES[useSpeed()];
  const clip = (name: SpeechClip): Clip => ({
    key: clipKey(name),
    load: scan ? (wanted) => load(scan, spoken, name, pace, wanted) : silentClip,
  });
  const medicine = (index: number) => clip({ kind: "medicine", index });

  return {
    medicine,
    /** "Play all": it ends with the safety line (S6). */
    all: [clip("summary"), ...spoken.medicines.map((_, index) => medicine(index)), clip("safety")],
  };
}
