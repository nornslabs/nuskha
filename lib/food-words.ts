import type { Timing } from "@/lib/normalise";

// Food timing as a prescription may write it, in English and the Indian languages Nuskha speaks.
// Only listed phrases are understood; anything else stays as written (S1: never guess).
const PHRASES: Record<Timing, string[]> = {
  Before: [
    "\\b(?:BF|BEFORE FOOD|BEFORE MEALS?)\\b",
    "(?:खाने|भोजन) (?:से|के) (?:पहले|पूर्व)",
    "(?:খাওয়ার|খাবার|আহারের|ভোজনের) (?:আগে|পূর্বে)",
    "जेवणा(?:पूर्वी|आधी|अगोदर)",
    "(?:உணவுக்கு|உணவிற்கு|சாப்பிடுவதற்கு) ?முன்",
    "(?:భోజనం|భోజనానికి|తినడానికి) ?(?:కంటే )?ముందు",
    "ಊಟ(?:ದ|ಕ್ಕೆ|ಕ್ಕಿಂತ) ?(?:ಮೊದಲು|ಮುಂಚೆ)",
    "(?:જમ્યા|જમતા|ભોજન) (?:પહેલાં|પહેલા)",
    "(?:ਖਾਣੇ|ਭੋਜਨ|ਰੋਟੀ) ਤੋਂ ਪਹਿਲਾਂ",
    "ഭക്ഷണത്തിന് ?(?:മുമ്പ്|മുൻപ്)",
    "(?:ଖାଇବା|ଭୋଜନ) (?:ପୂର୍ବରୁ|ପୂର୍ବେ|ଆଗରୁ)",
  ],
  After: [
    "\\b(?:PC|AFTER FOOD|AFTER MEALS?)\\b",
    "(?:खाने|भोजन) के (?:बाद|पश्चात)",
    "(?:খাওয়ার|খাবার|আহারের|ভোজনের) পর",
    "(?:जेवणा|जेवल्या)नंतर",
    "(?:(?:உணவுக்கு|உணவிற்கு)(?:ப்)? ?|சாப்பிட்ட )(?:பின்|பிறகு)",
    "(?:భోజనం|తిన్న) (?:తర్వాత|తరువాత)",
    "ಊಟದ (?:ನಂತರ|ಬಳಿಕ)",
    "(?:જમ્યા|ભોજન) (?:પછી|બાદ)",
    "(?:ਖਾਣੇ|ਭੋਜਨ|ਰੋਟੀ) ਤੋਂ ਬਾਅਦ",
    "ഭക്ഷണ(?:ത്തിന് ?)?ശേഷം",
    "(?:ଖାଇବା|ଭୋଜନ) ପରେ",
  ],
};

/** One spelling for each character, so that "য়" typed either way matches. */
function canonical(text: string): string {
  return text.normalize("NFC").replace(/[\u200c\u200d]/g, "").replace(/\s+/g, " ").toUpperCase();
}

const PATTERNS = (Object.keys(PHRASES) as Timing[]).map(
  (timing) => [timing, new RegExp(PHRASES[timing].join("|").normalize("NFC"), "u")] as const,
);

/** Before or after food, or null when neither or both are written. */
export function foodTiming(text: string): Timing | null {
  const written = canonical(text);
  const found = PATTERNS.filter(([, pattern]) => pattern.test(written));
  return found.length === 1 ? found[0][0] : null;
}
