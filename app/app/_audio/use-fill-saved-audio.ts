import { useEffect } from "react";
import { fillAllSavedAudio, fillSavedAudio } from "./fill-saved-audio";

/** Runs `work` now, and again whenever the connection comes back. */
function nowAndOnline(work: () => Promise<void>) {
  const run = () => void work().catch((error: unknown) => console.warn("Saved audio not completed:", error));
  run();
  window.addEventListener("online", run);
  return () => window.removeEventListener("online", run);
}

/** Fills gaps in saved audio as the app opens, and as a saved prescription is opened (`openedId`). */
export function useFillSavedAudio(openedId: string | null) {
  useEffect(() => nowAndOnline(fillAllSavedAudio), []);
  useEffect(() => (openedId ? nowAndOnline(() => fillSavedAudio(openedId)) : undefined), [openedId]);
}
