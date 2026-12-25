// Where the family audio and its parts are kept. The language is in every name,
// so that audio made before a language change is never served after it (R3.17).
import type { SavedPrescription } from "@/lib/records";

export function personCacheKey(person: string | null): string {
  if (!person?.trim()) return "default";
  return Buffer.from(person.trim().toLowerCase(), "utf8").toString("base64url").slice(0, 24);
}

export function sharePaths({ id, language }: SavedPrescription, person: string | null) {
  const folder = `prescriptions/${id}`;
  const key = `${language}-${personCacheKey(person)}`;
  return {
    audio: `${folder}/share-${key}.m4a`,
    separate: `${folder}/share-${key}.clips.json`,
    intro: `${folder}/share-intro-${key}.wav`,
    safety: `${folder}/share-safety-${language}.wav`,
    medicine: (index: number) => `${folder}/share-med-${language}-${index}.wav`,
  };
}

/** Every file kept for the current person and for no person, in the prescription's language. */
export function shareCachePaths(prescription: SavedPrescription): string[] {
  const shared = sharePaths(prescription, null);
  return [
    ...[prescription.person, null].flatMap((person) => {
      const { audio, separate, intro } = sharePaths(prescription, person);
      return [audio, separate, intro];
    }),
    shared.safety,
    ...prescription.medicines.map((_, index) => shared.medicine(index)),
  ];
}
