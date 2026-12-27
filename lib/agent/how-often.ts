// How often a text says a medicine is taken, in any of the 11 languages. The digit 1
// of "1-0-1" lets "once a day" past the number check, so what is said has to be
// counted (#201). Only the wordings listed are found.
import type { Language } from "@/lib/records";

type Words = {
  numbers: Record<string, number>;
  /** What follows a number to make it a count: "times". */
  times: string;
  /** One word that is a count by itself: "twice". */
  whole?: Record<string, number>;
  /** "A day", as in "twice a day". Never the "days" of "30 days". */
  day: string;
  week: string;
  tablet: string;
  /** "Every 8 hours", with the number between them. */
  every: string;
  hours: string;
};

const END = "(?![\\p{L}\\p{M}])";

const WORDS: Record<Language, Words> = {
  "en-IN": {
    numbers: { one: 1, a: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6 },
    times: `(?<!\\bat (?:a|one) )times?${END}`,
    whole: { "once(?! (?:you|the|it|your|all|done|they|that)\\b)": 1, twice: 2, thrice: 3 },
    day: `(?:(?:a|per|each|every|in a|in one) day|daily|everyday)${END}`,
    week: "week|month|fortnight", tablet: "tablet|pill|capsule", every: "every", hours: "hour|hr",
  },
  "hi-IN": {
    numbers: { "एक ही": 1, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5 },
    times: `(?:बार|दफ़ा|दफा)${END}(?! में)`,
    day: "दिन में|दिनभर|दिन भर|हर दिन|रोज़|रोज|प्रतिदिन|दैनिक",
    week: "हफ़्त|हफ्त|सप्ताह|महीन|माह", tablet: "गोली|गोलियाँ|गोलियां|टैबलेट|कैप्सूल", every: "हर|प्रत्येक", hours: "घंट|घण्ट",
  },
  "bn-IN": {
    numbers: { "এক": 1, "দুই": 2, "দু": 2, "তিন": 3, "চার": 4, "পাঁচ": 5 },
    times: `(?:বার|বেলা)${END}`,
    day: "দিনে|দিনের মধ্যে|প্রতিদিন|প্রতি দিন|রোজ|দৈনিক",
    week: "সপ্তাহ|মাস", tablet: "(?:টি|টা)? ?(?:ট্যাবলেট|বড়ি|ক্যাপসুল)", every: "প্রতি", hours: "ঘণ্টা|ঘন্টা",
  },
  "mr-IN": {
    numbers: { "एकच": 1, "एक": 1, "दोन": 2, "तीन": 3, "चार": 4, "पाच": 5 },
    times: `(?:वेळा|वेळेस|वेळेला|वेळ|बार)${END}`,
    whole: { "एकदाच": 1, "एकदा": 1, "दोनदा": 2, "तीनदा": 3 },
    day: "दिवसातून|दिवसात|दिवसाला|दिवसभर|दररोज|रोज|प्रतिदिन",
    week: "आठवड|महिन", tablet: "गोळी|गोळ्या|टॅबलेट|कॅप्सूल", every: "दर", hours: "तास",
  },
  "ta-IN": {
    numbers: { "ஒரே ஒரு": 1, "ஒரு": 1, "ஒன்று": 1, "இரண்டு": 2, "இரு": 2, "மூன்று": 3, "மும்": 3, "நான்கு": 4, "நாலு": 4, "ஐந்து": 5 },
    // "ஒருவேளை", in one word, is "perhaps".
    times: "(?:முறை|தடவை|தரம்|(?<!ஒரு)வேளை)",
    day: "நாளைக்கு|நாளுக்கு|நாளில்|நாள்தோறும்|தினமும்|தினசரி|தினம்",
    week: "வார|மாதம்|மாதத்", tablet: "மாத்திரை|கேப்சூல்", every: "ஒவ்வொரு", hours: "மணி ?நேர",
  },
  "te-IN": {
    numbers: { "ఒక్క": 1, "ఒక": 1, "రెండు": 2, "మూడు": 3, "నాలుగు": 4, "ఐదు": 5 },
    times: "(?:సార్లు|సారి|మార్లు|పూటలు|పూట)",
    day: "రోజుకు|రోజుకి|రోజులో|రోజువారీ|ప్రతిరోజు|ప్రతి రోజు|రోజూ",
    week: "వారం|వారాని|నెల", tablet: "మాత్ర|టాబ్లెట్|ట్యాబ్లెట్|క్యాప్సూల్", every: "ప్రతి", hours: "గంట",
  },
  "kn-IN": {
    numbers: { "ಒಂದೇ": 1, "ಒಂದು": 1, "ಎರಡು": 2, "ಮೂರು": 3, "ನಾಲ್ಕು": 4, "ಐದು": 5 },
    times: "(?:ಬಾರಿ|ಸಲ|ಸಾರಿ|ಹೊತ್ತು)",
    whole: { "ಒಮ್ಮೆ": 1 },
    day: "ದಿನಕ್ಕೆ|ದಿನದಲ್ಲಿ|ಪ್ರತಿದಿನ|ಪ್ರತಿ ದಿನ|ದಿನಾಲೂ|ದಿನವೂ",
    week: "ವಾರ|ತಿಂಗಳ", tablet: "ಮಾತ್ರೆ|ಟ್ಯಾಬ್ಲೆಟ್|ಕ್ಯಾಪ್ಸೂಲ್", every: "ಪ್ರತಿ", hours: "ಗಂಟೆ",
  },
  "gu-IN": {
    numbers: { "એક જ": 1, "એક": 1, "બે": 2, "ત્રણ": 3, "ચાર": 4, "પાંચ": 5 },
    times: `(?:વાર|વખત)${END}`,
    day: "દિવસમાં|દિવસે|દરરોજ|રોજ|દૈનિક",
    week: "અઠવાડિ|મહિન", tablet: "ગોળી|ટેબ્લેટ|કેપ્સ્યુલ", every: "દર", hours: "કલાક",
  },
  "pa-IN": {
    numbers: { "ਇੱਕ": 1, "ਇਕ": 1, "ਦੋ": 2, "ਤਿੰਨ": 3, "ਚਾਰ": 4, "ਪੰਜ": 5 },
    times: `(?:ਵਾਰੀ|ਵਾਰ|ਵੇਲੇ)${END}`,
    day: "ਦਿਨ ਵਿੱਚ|ਦਿਨ ਵਿਚ|ਹਰ ਦਿਨ|ਰੋਜ਼|ਰੋਜ|ਦਿਹਾੜੀ",
    week: "ਹਫ਼ਤ|ਹਫਤ|ਮਹੀਨ", tablet: "ਗੋਲੀ|ਟੈਬਲੇਟ|ਕੈਪਸੂਲ", every: "ਹਰ", hours: "ਘੰਟ",
  },
  "ml-IN": {
    numbers: { "ഒരു": 1, "രണ്ട്": 2, "രണ്ടു": 2, "മൂന്ന്": 3, "മൂന്നു": 3, "നാല്": 4, "നാലു": 4, "അഞ്ച്": 5 },
    times: "(?:തവണ|നേരം|പ്രാവശ്യം|വട്ടം)",
    whole: { "ഒരിക്കൽ": 1 },
    day: "ദിവസത്തിൽ|ദിവസവും|ദിവസേന|ദിവസം|ദിനവും|പ്രതിദിനം",
    week: "ആഴ്ച|മാസ", tablet: "ഗുളിക|ടാബ്‌ലെറ്റ്|കാപ്സ്യൂൾ", every: "ഓരോ", hours: "മണിക്കൂ",
  },
  "od-IN": {
    numbers: { "ଗୋଟିଏ": 1, "ଏକ": 1, "ଦୁଇ": 2, "ତିନି": 3, "ଚାରି": 4, "ପାଞ୍ଚ": 5 },
    times: `(?:ଥର)${END}`,
    whole: { "ଥରେ": 1 },
    day: "ଦିନକୁ|ଦିନରେ|ପ୍ରତିଦିନ|ଦୈନିକ|ସବୁଦିନ|ରୋଜ",
    week: "ସପ୍ତାହ|ମାସ", tablet: "ବଟିକା|ଟାବଲେଟ|ବଡ଼ି|କ୍ୟାପସୁଲ", every: "ପ୍ରତି", hours: "ଘଣ୍ଟା",
  },
};

export type Stated = {
  /** Times a day, tablets a day, or a rhythm that is not daily and so fits no count. */
  kind: "times" | "tablets" | "not daily";
  count: number;
  start: number;
  end: number;
};

// Not inside a word or a longer number: "1-2 times" is not "2 times".
const START = "(?<![\\p{L}\\p{M}\\p{N}]|\\p{N}[-–./,])";
const DIGITS = "\\d+(?:[./]\\d+)?";
/** How far from a count, in characters, "a day" may be and still belong to it. */
const REACH = 18;
const EVERY_OTHER_DAY = new RegExp("\\b(?:alternate days?|every other day|weekly|monthly)\\b|एक दिन छोड़|दिवसाआड|ஒரு நாள் விட்டு", "giu");

const longestFirst = (words: string[]) => [...words].sort((a, b) => b.length - a.length);

function patternsOf({ numbers, times, whole = {}, day, week, tablet, every, hours }: Words) {
  const source = (text: string) => text.normalize("NFC");
  const make = (text: string, flags = "giu") => new RegExp(source(text), flags);
  const number = `(${DIGITS}|${longestFirst(Object.keys(numbers)).join("|")})`;
  return {
    counts: make(`${START}${number}\\s*${times}`),
    wholes: Object.entries(whole).map(([word, count]) => ({ count, pattern: make(`${START}${word}${END}`) })),
    tablets: make(`${START}${number}\\s*(?:${tablet})[\\p{L}\\p{M}]*`),
    interval: make(`(?:${START}(?:${every})\\s*)?${number}\\s*(?:${hours})[\\p{L}\\p{M}]*`),
    every: make(`${START}(?:${every})`, "iu"),
    // "30 दिन में" is how long, not how often. "एक दिन में" is still "a day".
    day: make(`(?<!\\d\\s*)${START}(?:${day})`, "iu"),
    oneDay: make(`${START}(?:${longestFirst(Object.keys(numbers).filter((word) => numbers[word] === 1)).join("|")})\\s*(?:${day})`),
    week: make(`${START}(?:${week})`, "iu"),
    valueOf: (written: string) => {
      const word = Object.keys(numbers).find((key) => source(key) === written.toLocaleLowerCase());
      if (word) return numbers[word];
      const [top, bottom = "1"] = written.split("/");
      return Number(top) / Number(bottom);
    },
  };
}

type Patterns = ReturnType<typeof patternsOf>;
const PATTERNS = Object.values(WORDS).map(patternsOf);

const found = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map((match) => ({ start: match.index, end: match.index + match[0].length, number: match[1], words: match[0] }));

function statedIn(text: string, patterns: Patterns, namesATime: boolean): Stated[] {
  const near = ({ start, end }: { start: number; end: number }, pattern: RegExp) =>
    pattern.test(text.slice(Math.max(0, start - REACH), start)) || pattern.test(text.slice(end, end + REACH));

  const intervals = found(text, patterns.interval)
    // "8 hours" alone is not how often, except in Tamil, where "8 மணி நேரத்திற்கு" is.
    .filter(({ words }) => patterns.every.test(words) || /^\d+\s*மணி/u.test(words) || /hourly|hrly/i.test(words))
    .map(({ start, end, number }) => ({ kind: "times" as const, count: 24 / patterns.valueOf(number), start, end }));

  const written = [
    ...found(text, patterns.counts).map((at) => ({ ...at, count: patterns.valueOf(at.number) })),
    ...patterns.wholes.flatMap(({ pattern, count }) => found(text, pattern).map((at) => ({ ...at, count }))),
  ];
  const totalGiven = intervals.length > 0 || written.some(({ count }) => count > 1);
  const counts = written.flatMap(({ start, end, count }): Stated[] => {
    const at = { start, end };
    if (near(at, patterns.week)) return [{ ...at, kind: "not daily", count }];
    // "Once in the morning and once at night" is not once a day, nor is "twice a day,
    // once in the morning and once at night", nor "once every 8 hours".
    if (count === 1 && (namesATime ? totalGiven || !near(at, patterns.day) : intervals.length > 0)) return [];
    return [{ ...at, kind: "times", count }];
  });

  // "1 tablet in the morning and 1 at night", and "1 tablet twice", are amounts for each time.
  const each = namesATime || counts.length > 0 || intervals.length > 0;
  const tablets = each ? [] : found(text, patterns.tablets)
    .filter((at) => near(at, patterns.day))
    .map(({ start, end, number }) => ({ kind: "tablets" as const, count: patterns.valueOf(number), start, end }));

  return [...intervals, ...counts, ...tablets];
}

/** Every statement of how often in a text. `namesATime`: it also names a time of day. */
export function howOftenIn(text: string, namesATime: boolean): Stated[] {
  return [
    ...PATTERNS.flatMap((patterns) => statedIn(text, patterns, namesATime)),
    ...found(text, EVERY_OTHER_DAY).map(({ start, end }) => ({ kind: "not daily" as const, count: 0, start, end })),
  ];
}

/** A text without the counts it states and the "one" of "in one day", leaving the numbers that are doses. */
export function withoutHowOften(text: string, stated: Stated[]): string {
  const counts = stated.filter(({ kind }) => kind === "times").map(({ start, end }) => ({ start, end }));
  const days = PATTERNS.flatMap(({ oneDay }) => found(text, oneDay));
  return [...counts, ...days].reduce(
    (left, { start, end }) => left.slice(0, start) + " ".repeat(end - start) + left.slice(end),
    text,
  );
}
