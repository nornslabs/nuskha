// Completes the audio of saved prescriptions: one whose recording did not finish,
// and copies saved before audio was kept (R7.1, R8.16).
import { readClip } from "@/lib/saved/clip-store";
import { getSavedPrescription, listSavedPrescriptions, type DeviceSavedPrescription } from "@/lib/saved/device-store";
import * as api from "../_components/scan-api";
import { PACES, savedSpeed } from "../_store/speed";
import { clipKey, keepAudio, type Pacing } from "./saved-audio";

/** Under half of the 60 a minute one visitor may ask for, so that Play still has room. */
const GAP_MS = 2_100;

async function fill(item: DeviceSavedPrescription, pacing: Pacing) {
  const spoken = { ...item, summary: item.summary ?? "" };
  // A recording that stopped part way is finished at the speed it was begun with.
  const pace = (await readClip(item.id, clipKey("summary")))?.pace ?? PACES[savedSpeed()];
  await keepAudio(item, spoken, pace, null, { ...pacing, stopOnFailure: true });
}

/** The one on screen, which may be played at any moment, so it is not slowed. */
export async function fillSavedAudio(id: string): Promise<void> {
  const item = getSavedPrescription(id);
  if (item && navigator.onLine) await fill(item, {});
}

let filling = false;
let askedAgain = false;

/** All of them, slowly. The one being read or explained records its own. */
export async function fillAllSavedAudio(): Promise<void> {
  // Asked while under way, such as on reconnecting: what failed gets another pass.
  askedAgain = true;
  if (filling) return;
  filling = true;
  try {
    while (askedAgain) {
      askedAgain = false;
      for (const item of listSavedPrescriptions()) {
        if (!navigator.onLine) break;
        if (item.id !== api.savedScan()?.id) await fill(item, { gapMs: GAP_MS });
      }
    }
  } finally {
    filling = false;
  }
}
