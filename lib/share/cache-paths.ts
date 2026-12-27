// Where the family audio and its parts are kept. The language is in every name,
// so that audio made before a language change is never served after it (R3.17).
import { randomUUID } from "node:crypto";
import type { SavedPrescription } from "@/lib/records";

export function personCacheKey(person: string | null): string {
  if (!person?.trim()) return "default";
  return Buffer.from(person.trim().toLowerCase(), "utf8").toString("base64url").slice(0, 24);
}

/** One for each link, so that the end of one never takes the audio of another. */
export const linkAudioPath = (prescriptionId: string) => `prescriptions/${prescriptionId}/share-link-${randomUUID()}.m4a`;

export function sharePaths({ id, language }: SavedPrescription, person: string | null) {
  const folder = `prescriptions/${id}`;
  const key = `${language}-${personCacheKey(person)}`;
  return {
    audio: `${folder}/share-${key}.m4a`,
    intro: `${folder}/share-intro-${key}.wav`,
    safety: `${folder}/share-safety-${language}.wav`,
    medicine: (index: number) => `${folder}/share-med-${language}-${index}.wav`,
  };
}
