// The error screens' recordings (R3.16). They are fetched ahead and kept, because
// the error to be explained is often that the phone has lost its connection.
import { useEffect } from "react";
import { ERROR_KINDS, errorClipPath, type ErrorKind } from "@/lib/error-speech";
import type { Language } from "@/lib/records";
import type { Clip } from "./use-clip-player";

const kept = new Map<string, Promise<Blob>>();

function recording(path: string): Promise<Blob> {
  const found = kept.get(path);
  if (found) return found;
  const fetched = fetch(path).then((response) => {
    if (!response.ok) throw new Error("recording_unavailable");
    return response.blob();
  });
  kept.set(path, fetched);
  // Not kept, so the next Listen asks again.
  fetched.catch(() => kept.delete(path));
  return fetched;
}

export function useKeepErrorClips(language: Language) {
  useEffect(() => {
    // A failure is reported when Listen is pressed, not before.
    for (const kind of ERROR_KINDS) recording(errorClipPath(kind, language)).catch(() => {});
  }, [language]);
}

export const errorClip = (kind: ErrorKind, language: Language): Clip => ({
  key: `error-${kind}`,
  load: () => recording(errorClipPath(kind, language)),
});
