// The clips of one prescription: the summary, each medicine and the safety line.
import { fetchSpeech, type Scan, type SpeechClip } from "../_components/scan-api";
import { savedPace } from "./pace";
import { silentClip } from "./silent-clip";
import type { Clip } from "./use-clip-player";

export const clipKey = (clip: SpeechClip) => (typeof clip === "string" ? clip : `medicine-${clip.index}`);

/** `scan` is null for sample data, which has no server to speak it and plays silence. */
export function prescriptionClips(scan: Scan | null, medicineCount: number) {
  const clip = (name: SpeechClip): Clip => ({
    key: clipKey(name),
    load: scan ? (wanted) => fetchSpeech(scan, name, savedPace(), wanted) : silentClip,
  });
  const medicine = (index: number) => clip({ kind: "medicine", index });

  return {
    medicine,
    /** "Play all": it ends with the safety line (S6). */
    all: [clip("summary"), ...Array.from({ length: medicineCount }, (_, index) => medicine(index)), clip("safety")],
  };
}
