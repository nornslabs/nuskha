import type { Language } from "@/lib/records";

const SCRIPT_RANGES: Array<[Language, RegExp]> = [
  ["bn-IN", /[\u0980-\u09FF]/], // Bengali
  ["hi-IN", /[\u0900-\u097F]/], // Devanagari (Hindi/Marathi)
  ["ta-IN", /[\u0B80-\u0BFF]/], // Tamil
  ["te-IN", /[\u0C00-\u0C7F]/], // Telugu
  ["kn-IN", /[\u0C80-\u0CFF]/], // Kannada
  ["gu-IN", /[\u0A80-\u0AFF]/], // Gujarati
  ["pa-IN", /[\u0A00-\u0A7F]/], // Gurmukhi (Punjabi)
  ["ml-IN", /[\u0D00-\u0D7F]/], // Malayalam
  ["od-IN", /[\u0B00-\u0B7F]/], // Odia
];

/**
 * Detects an Indian language from Unicode script characters in text.
 * Returns null if the text is only Latin/ASCII or has no clear script match.
 */
export function detectScriptLanguage(text: string): Language | null {
  if (!text) return null;
  let best: Language | null = null;
  let bestCount = 0;
  for (const [lang, pattern] of SCRIPT_RANGES) {
    const matches = text.match(new RegExp(pattern.source, "g"));
    const count = matches?.length ?? 0;
    if (count > bestCount) {
      bestCount = count;
      best = lang;
    }
  }
  return bestCount > 0 ? best : null;
}
