// The clips of one prescription: the summary, each medicine and the safety line.
import { fetchSpeech, type Scan, type SpeechClip } from "../_components/scan-api";
import { PACES, useSpeed } from "../_store/speed";
import { silentClip } from "./silent-clip";
import type { Clip } from "./use-clip-player";

export const clipKey = (clip: SpeechClip) => (typeof clip === "string" ? clip : `medicine-${clip.index}`);

/** At the chosen speed. `scan` is null for sample data, which has no server to speak it and plays silence. */
export function usePrescriptionClips(scan: Scan | null, medicineCount: number) {
  const pace = PACES[useSpeed()];
  const makeAll = (chosenPace: number) => {
    const clip = (name: SpeechClip): Clip => ({
      key: clipKey(name),
      load: scan ? (wanted) => fetchSpeech(scan, name, chosenPace, wanted) : silentClip,
    });
    const medicine = (index: number) => clip({ kind: "medicine", index });
    return {
      medicine,
      all: [clip("summary"), ...Array.from({ length: medicineCount }, (_, index) => medicine(index)), clip("safety")],
    };
  };
  const normal = makeAll(pace);

  return {
    medicine: normal.medicine,
    /** "Play all": it ends with the safety line (S6). */
    all: normal.all,
    /** "Read slowly": replays the full explanation at 0.75x pace. */
    allSlow: makeAll(PACES.slow).all,
  };
}
