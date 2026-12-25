// The opening sentence of the family audio. Client-safe: the sheet quotes it (S5).
import type { Language } from "@/lib/records";

/** Builds the family intro sentence without numbering for a single medicine (R7.8). */
export function buildFamilyIntro(person: string | null, medicineCount: number, language: Language): string {
  const who = person?.trim();
  if (language === "hi-IN") {
    if (medicineCount === 1) {
      return who ? `${who} के पर्चे में एक दवा है।` : "इस पर्चे में एक दवा है।";
    }
    return who
      ? `${who} के पर्चे में ${medicineCount} दवाएँ हैं।`
      : `इस पर्चे में ${medicineCount} दवाएँ हैं।`;
  }
  if (language === "ta-IN") {
    if (medicineCount === 1) {
      return who ? `${who} மருந்துச் சீட்டில் ஒரு மருந்து உள்ளது.` : "இந்த மருந்துச் சீட்டில் ஒரு மருந்து உள்ளது.";
    }
    return who
      ? `${who} மருந்துச் சீட்டில் ${medicineCount} மருந்துகள் உள்ளன.`
      : `இந்த மருந்துச் சீட்டில் ${medicineCount} மருந்துகள் உள்ளன.`;
  }
  if (medicineCount === 1) {
    return who ? `This is ${who}'s prescription with one medicine.` : "This prescription has one medicine.";
  }
  return who
    ? `This is ${who}'s prescription with ${medicineCount} medicines.`
    : `This prescription has ${medicineCount} medicines.`;
}
