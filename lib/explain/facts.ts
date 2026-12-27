import { foodTiming } from "@/lib/food-words";
import type { Language, Medicine } from "@/lib/records";
import { writtenFrequency } from "./fallback";

// The model words each sentence; this checks that the facts in it are the paper's (S1).

/** Stems for morning, noon and night (evening included), then other words for how often. */
const WORDS: Record<Language, [string, string, string, string]> = {
  "en-IN": ["morning", "noon\\b|afternoon|midday", "night|evening|bedtime", "(?:once|twice|thrice|times|daily|every)\\b"],
  "hi-IN": ["सुबह|सवेरे|प्रातः", "दोपहर", "रात|शाम", "बार(?![\\p{L}\\p{M}])|रोज|प्रतिदिन"],
  "bn-IN": ["সকাল", "দুপুর", "রাত|সন্ধ্যা|বিকাল|বিকেল", "(?:এক|দুই|দু|তিন) ?বার|বার(?![\\p{L}\\p{M}])|রোজ|প্রতিদিন|দৈনিক"],
  "mr-IN": ["सकाळ", "दुपार", "रात|संध्याकाळ", "वेळा|दररोज|रोज"],
  "ta-IN": ["காலை", "மதிய|பிற்பகல்", "இரவ|மாலை", "முறை|வேளை|தினமும்|தினசரி"],
  "te-IN": ["ఉదయ|పొద్దున", "మధ్యాహ్న", "రాత్రి|సాయంత్ర", "సార్లు|సారి|రోజూ|ప్రతిరోజు"],
  "kn-IN": ["ಬೆಳಿಗ್ಗೆ|ಬೆಳಗ್ಗೆ|ಮುಂಜಾನೆ", "ಮಧ್ಯಾಹ್ನ", "ರಾತ್ರಿ|ಸಂಜೆ", "ಬಾರಿ|ಸಲ(?![\\p{L}\\p{M}])|ಪ್ರತಿದಿನ|ದಿನಾಲೂ"],
  "gu-IN": ["સવાર", "બપોર", "રાત|સાંજ", "વાર(?![\\p{L}\\p{M}])|વખત|દરરોજ|રોજ"],
  "pa-IN": ["ਸਵੇਰ", "ਦੁਪਹਿਰ", "ਰਾਤ|ਸ਼ਾਮ", "ਵਾਰ(?![\\p{L}\\p{M}])|ਰੋਜ਼"],
  "ml-IN": ["രാവിലെ", "ഉച്ച", "രാത്രി|വൈകുന്നേര|വൈകിട്ട്", "തവണ|നേരം|ദിവസവും|ദിനവും"],
  "od-IN": ["ସକାଳ", "ମଧ୍ୟାହ୍ନ|ଦ୍ୱିପହର", "ରାତି|ରାତ୍ର|ସନ୍ଧ୍ୟା", "ଥର|ପ୍ରତିଦିନ|ରୋଜ"],
};

/** A word starts where no letter or mark comes before it: "খাবার" does not say "বার". */
const says = (text: string, words: string) =>
  new RegExp(`(?<![\\p{L}\\p{M}])(?:${words.normalize("NFC")})`, "iu").test(text);

/** Whether morning, noon and night are each named in a text. */
export function timesOfDayIn(text: string, language: Language): [boolean, boolean, boolean] {
  const [morning, noon, night] = WORDS[language];
  const composed = text.normalize("NFC");
  return [says(composed, morning), says(composed, noon), says(composed, night)];
}

/**
 * Whether a medicine's sentence, its name taken out, says when to take it, food and
 * days as read from the paper, and nothing about them that the paper does not.
 * `numbers` are those found in the sentence.
 */
export function saysTheFacts(sentence: string, medicine: Medicine, language: Language, numbers: string[]): boolean {
  const text = sentence.normalize("NFC");
  const [morning, noon, night, often] = WORDS[language];
  const times = [morning, noon, night].map((words) => says(text, words));

  // How often, when unsure, is said by fixed words added afterwards: none of it is the model's.
  const unsure = writtenFrequency(medicine) !== null;
  if (unsure && (times.some(Boolean) || says(text, often))) return false;
  const { boxes, whenNeeded, foodTiming: food, days } = medicine;
  if (!unsure && !whenNeeded.value && boxes.state === "ok" && boxes.value) {
    // Either every time of day and no other, or none and the count: "twice a day".
    const named = times.some(Boolean);
    const counted = medicine.timesPerDay.value !== null && numbers.includes(String(medicine.timesPerDay.value));
    if (named ? boxes.value.some((amount, time) => (amount > 0) !== times[time]) : !counted) return false;
  }

  const written = food.state === "ok" ? food.value?.toLowerCase() : null;
  const timing = written === "before" ? "Before" : written === "after" ? "After" : null;
  if ((timing || food.value === null) && foodTiming(text) !== timing) return false;

  return days.state !== "ok" || days.value === null || numbers.includes(String(days.value));
}
