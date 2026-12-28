// Deterministic answer for "what/how many should I take in the morning/noon/night?"
// and strict refusal for "may I take two pills at night?" questions.
import { askCopy } from "@/lib/answer/copy";
import { sourceLines } from "@/lib/answer/grounding";
import { formatAmount } from "@/lib/design/medicine-lines";
import type { Language, Medicine } from "@/lib/records";
import type { CheckedAnswer } from "./check";
import { paperParts, scheduleOf, timesNamed } from "./paper";
import { medicinesAsked } from "./question-medicine";
import { asksForInformation, asksPermission, asksToChange } from "./questions";

const SLOT_NAMES = ["morning", "noon", "night"] as const;
export type TimeSlot = 0 | 1 | 2;

// Common Romanized / transliterated time-of-day words typed by users in Latin script.
const ROMANIZED_SLOTS: readonly [RegExp, RegExp, RegExp] = [
  /\b(?:sokal\w*|shokal\w*|subah|subha|savere|pratah|kalai|kaalai|udayam|beligge|belagge|saware|ravile|sakali|sakala)\b/i,
  /\b(?:dupur\w*|dopah\w*|dopeh\w*|dophar|madhiy\w*|mathiy\w*|madhyahn\w*|dupar\w*|bapore|dupehar|uchayk\w*|dvipahar)\b/i,
  /\b(?:raat\w*|rate|ratri|raatri|shaam|sham|sandhy\w*|sondh\w*|bikal\w*|bikel\w*|iravu|iravil|maalai|raatri|ratri|sanje|saanj|vaikitt)\b/i,
];

// Exclude tool/action requests and reading logs so only schedule questions are intercepted.
const NON_SCHEDULE_INTENT =
  /\b(?:remind\w*|alarm|refill|reorder|run out|ran out|empty|book|lab|blood test|price|cost|cheap|generic|call|phone|ring|side[- ]?effect|sugar|glucose|bp|blood pressure|weight|reading|log|record|save|remember|allergy|allergies|instead|swap|replace|shift|move)\b|রিমাইন্ডার|অ্যালার্ম|রিফিল|দাম|কল|ফোন|সুগার|প্রেসার|रिमाइंडर|अलार्म|रिफिल|कीमत|दाम|कॉल|फोन|शुगर|बीपी|நினைவூட்ட|விலை|அழை|சர்க்கரை/iu;

// Matches extra/higher-dose permission asks in English and common Romanized/native phrasings.
const EXCESS_DOSE_PATTERN =
  /\b(?:double|twice as much|extra|more than|two|three|four|2|3|4)\s*(?:pills?|tabs?|tablets?|caps?|capsules?|doses?|ta|ti|goli|goliyan|khawa|khabo|nebo|khai|lu|le)?\b|দুইটা|দুটি|দুটো|বেশি|ডাবল|दो\s*गोली|ज़्यादा|ज्यादा|डबल|இரண்டு\s*மாத்திரை/iu;

const PERMISSION_OR_CHANGE =
  /\b(?:can i|may i|should i|could i|is it ok\w*|safe to|allowed to|khabo ki|nebo ki|khete pari|nite pari|le sakta|le sakti|khau kya|khaun)\b|পারি\s*কি|খেতে\s*পারি|নিতে\s*পারি|सकता\s*हूँ|सकती\s*हूँ|ले\s*लूँ|முடியுமா|எடுக்கலாமா/iu;

const WORD_NUMBERS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  double: 2,
  "এক": 1,
  "দুই": 2,
  "দুইটা": 2,
  "দুটি": 2,
  "দুটো": 2,
  "दो": 2,
  "तीन": 3,
  "இரண்டு": 2,
};

const NO_MEDICINE_AT: Record<Language, Record<TimeSlot, string>> = {
  "en-IN": {
    0: "No medicine on this prescription is scheduled for the morning.",
    1: "No medicine on this prescription is scheduled for noon.",
    2: "No medicine on this prescription is scheduled for night.",
  },
  "bn-IN": {
    0: "এই প্রেসক্রিপশনে সকালের জন্য কোনো ওষুধ নির্ধারিত নেই।",
    1: "এই প্রেসক্রিপশনে দুপুরের জন্য কোনো ওষুধ নির্ধারিত নেই।",
    2: "এই প্রেসক্রিপশনে রাতের জন্য কোনো ওষুধ নির্ধারিত নেই।",
  },
  "hi-IN": {
    0: "इस पर्चे में सुबह के लिए कोई दवा निर्धारित नहीं है।",
    1: "इस पर्चे में दोपहर के लिए कोई दवा निर्धारित नहीं है।",
    2: "इस पर्चे में रात के लिए कोई दवा निर्धारित नहीं है।",
  },
  "ta-IN": {
    0: "இந்த மருந்துச்சீட்டில் காலை நேரத்திற்கு எந்த மருந்தும் குறிப்பிடப்படவில்லை.",
    1: "இந்த மருந்துச்சீட்டில் மதிய நேரத்திற்கு எந்த மருந்தும் குறிப்பிடப்படவில்லை.",
    2: "இந்த மருந்துச்சீட்டில் இரவு நேரத்திற்கு எந்த மருந்தும் குறிப்பிடப்படவில்லை.",
  },
  "mr-IN": {
    0: "या प्रिस्क्रिप्शनमध्ये सकाळसाठी कोणतेही औषध दिलेले नाही.",
    1: "या प्रिस्क्रिप्शनमध्ये दुपारसाठी कोणतेही औषध दिलेले नाही.",
    2: "या प्रिस्क्रिप्शनमध्ये रात्रीसाठी कोणतेही औषध दिलेले नाही.",
  },
  "te-IN": {
    0: "ఈ ప్రిస్క్రిప్షన్‌లో ఉదయం కోసం ఏ మందు సూచించబడలేదు.",
    1: "ఈ ప్రిస్క్రిప్షన్‌లో మధ్యాహ్నం కోసం ఏ మందు సూచించబడలేదు.",
    2: "ఈ ప్రిస్క్రిప్షన్‌లో రాత్రి కోసం ఏ మందు సూచించబడలేదు.",
  },
  "kn-IN": {
    0: "ಈ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್‌ನಲ್ಲಿ ಬೆಳಿಗ್ಗೆಗಾಗಿ ಯಾವುದೇ ಔಷಧಿಯನ್ನು ಸೂಚಿಸಲಾಗಿಲ್ಲ.",
    1: "ಈ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್‌ನಲ್ಲಿ ಮಧ್ಯಾಹ್ನಕ್ಕಾಗಿ ಯಾವುದೇ ಔಷಧಿಯನ್ನು ಸೂಚಿಸಲಾಗಿಲ್ಲ.",
    2: "ಈ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್‌ನಲ್ಲಿ ರಾತ್ರಿಗಾಗಿ ಯಾವುದೇ ಔಷಧಿಯನ್ನು ಸೂಚಿಸಲಾಗಿಲ್ಲ.",
  },
  "gu-IN": {
    0: "આ પ્રિસ્ક્રિપ્શનમાં સવાર માટે કોઈ દવા લખેલી નથી.",
    1: "આ પ્રિસ્ક્રિપ્શનમાં બપોર માટે કોઈ દવા લખેલી નથી.",
    2: "આ પ્રિસ્ક્રિપ્શનમાં રાત માટે કોઈ દવા લખેલી નથી.",
  },
  "pa-IN": {
    0: "ਇਸ ਪਰਚੀ ਵਿੱਚ ਸਵੇਰ ਲਈ ਕੋਈ ਦਵਾਈ ਨਹੀਂ ਲਿਖੀ ਗਈ।",
    1: "ਇਸ ਪਰਚੀ ਵਿੱਚ ਦੁਪਹਿਰ ਲਈ ਕੋਈ ਦਵਾਈ ਨਹੀਂ ਲਿਖੀ ਗਈ।",
    2: "ਇਸ ਪਰਚੀ ਵਿੱਚ ਰਾਤ ਲਈ ਕੋਈ ਦਵਾਈ ਨਹੀਂ ਲਿਖੀ ਗਈ।",
  },
  "ml-IN": {
    0: "ഈ കുറിപ്പടിയിൽ രാവിലെ കഴിക്കാനായി മരുന്നുകളൊന്നും നിർദ്ദേശിച്ചിട്ടില്ല.",
    1: "ഈ കുറിപ്പടിയിൽ ഉച്ചയ്ക്ക് കഴിക്കാനായി മരുന്നുകളൊന്നും നിർദ്ദേശിച്ചിട്ടില്ല.",
    2: "ഈ കുറിപ്പടിയിൽ രാത്രി കഴിക്കാനായി മരുന്നുകളൊന്നും നിർദ്ദേശിച്ചിട്ടില്ല.",
  },
  "od-IN": {
    0: "ଏହି ପ୍ରେସକ୍ରିପସନରେ ସକାଳ ପାଇଁ କୌଣସି ଔଷଧ ନିର୍ଦ୍ଧାରିତ ନାହିଁ।",
    1: "ଏହି ପ୍ରେସକ୍ରିପସନରେ ମଧ୍ୟାହ୍ନ ପାଇଁ କୌଣସି ଔଷଧ ନିର୍ଦ୍ଧାରିତ ନାହିଁ।",
    2: "ଏହି ପ୍ରେସକ୍ରିପସନରେ ରାତି ପାଇଁ କୌଣସି ଔଷଧ ନିର୍ଦ୍ଧାରିତ ନାହିଁ।",
  },
};

const CHECK_WITH_PHARMACIST: Record<Language, string> = {
  "en-IN": "Please confirm with your doctor or pharmacist if unsure.",
  "bn-IN": "নিশ্চিত হতে আপনার ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলুন।",
  "hi-IN": "पुष्टि के लिए अपने डॉक्टर या फार्मासिस्ट से पूछें।",
  "ta-IN": "சந்தேகம் இருந்தால் உங்கள் மருத்துவர் அல்லது மருந்தாளரிடம் உறுதிசெய்யுங்கள்.",
  "mr-IN": "खात्री करण्यासाठी तुमच्या डॉक्टर किंवा फार्मासिस्टला विचारा.",
  "te-IN": "సందేహం ఉంటే మీ డాక్టర్ లేదా ఫार्మసిస్ట్‌ని సంప్రదించండి.",
  "kn-IN": "ಸಂದೇಹವಿದ್ದರೆ ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಔಷಧಿಕಾರರೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
  "gu-IN": "ખાતરી કરવા માટે તમારા ડૉક્ટર અથવા ફાર્માસિસ્ટને પૂછો.",
  "pa-IN": "ਪੁਸ਼ਟੀ ਲਈ ਆਪਣੇ ਡਾਕਟਰ ਜਾਂ ਫਾਰਮਾਸਿਸਟ ਨਾਲ ਗੱਲ ਕਰੋ।",
  "ml-IN": "സംശയമുണ്ടെങ്കിൽ ഡോക്ടറുമായോ ഫാർമസിസ്റ്റുമായോ ഉറപ്പുവരുത്തുക.",
  "od-IN": "ନିଶ୍ଚିତ ହେବାକୁ ଆପଣଙ୍କ ଡାକ୍ତର କିମ୍ବା ଫାର୍ମାସିଷ୍ଟଙ୍କ ସହ କଥା ହୁଅନ୍ତୁ।",
};

const UNCLEAR_NOTE: Record<Language, (names: string) => string> = {
  "en-IN": (names) => `Timing is unclear or only when needed for: ${names}.`,
  "bn-IN": (names) => `এই ওষুধগুলোর সময় স্পষ্ট নয় বা প্রয়োজনে খেতে হবে: ${names}।`,
  "hi-IN": (names) => `इन दवाओं का समय स्पष्ट नहीं है या ज़रूरत होने पर लेनी हैं: ${names}।`,
  "ta-IN": (names) => `இந்த மருந்துகளின் நேரம் தெளிவாக இல்லை அல்லது தேவைப்படும்போது மட்டுமே: ${names}.`,
  "mr-IN": (names) => `या औषधांची वेळ स्पष्ट नाही किंवा गरज असेल तेव्हा घ्यावीत: ${names}.`,
  "te-IN": (names) => `ఈ మందుల సమయం స్పష్టంగా లేదు లేదా అవసరమైనప్పుడు మాత్రమే: ${names}.`,
  "kn-IN": (names) => `ಈ ಔಷಧಿಗಳ ಸಮಯ ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ ಅಥವಾ ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ: ${names}.`,
  "gu-IN": (names) => `આ દવાઓનો સમય સ્પષ્ટ નથી અથવા જરૂર પડે ત્યારે લેવાની છે: ${names}.`,
  "pa-IN": (names) => `ਇਹਨਾਂ ਦਵਾਈਆਂ ਦਾ ਸਮਾਂ ਸਪੱਸ਼ਟ ਨਹੀਂ ਹੈ ਜਾਂ ਲੋੜ ਪੈਣ 'ਤੇ ਲੈਣੀਆਂ ਹਨ: ${names}।`,
  "ml-IN": (names) => `ഈ മരുന്നുകളുടെ സമയം വ്യക്തമല്ല അല്ലെങ്കിൽ ആവശ്യമുള്ളപ്പോൾ മാത്രം: ${names}.`,
  "od-IN": (names) => `ଏହି ଔଷଧଗୁଡ଼ିକର ସମୟ ସ୍ପଷ୍ଟ ନୁହେଁ କିମ୍ବା ଆବଶ୍ୟକ ହେଲେ ନେବାକୁ ହେବ: ${names}।`,
};

function labelOf(medicine: Medicine): string {
  return [medicine.name.value, medicine.strength.value].filter(Boolean).join(" ").trim() || "this medicine";
}

function unitOf(medicine: Medicine, amount: number): string {
  const form = medicine.form.state === "ok" ? medicine.form.value?.trim().toLowerCase() : null;
  const base = form === "tablet" ? "tablet" : form === "capsule" ? "capsule" : "dose";
  return amount === 1 ? base : `${base}s`;
}

function breakdownParts(
  amounts: readonly [number, number, number],
  language: Language,
): string {
  const names = askCopy(language).timesOfDay;
  return amounts
    .flatMap((count, idx) => (count > 0 ? [`${formatAmount(count)} (${names[idx]})`] : []))
    .join(", ");
}

function formatSingleSlotAnswer(
  medicine: Medicine,
  amounts: readonly [number, number, number],
  slot: TimeSlot,
  language: Language,
): string {
  const name = labelOf(medicine);
  const pattern = `${formatAmount(amounts[0])}-${formatAmount(amounts[1])}-${formatAmount(amounts[2])}`;
  const slotName = askCopy(language).timesOfDay[slot];
  const slotCount = amounts[slot];
  const countText = formatAmount(slotCount);
  const breakdown = breakdownParts(amounts, language);

  if (slotCount === 0) {
    if (language === "bn-IN") {
      return `আপনার প্রেসক্রিপশন অনুযায়ী ${name} (${pattern}) ${slotName}ে নির্ধারিত নেই (মোট: ${breakdown})।`;
    }
    if (language === "hi-IN") {
      return `आपके पर्चे के अनुसार ${name} (${pattern}) ${slotName} में नहीं लेनी है (${breakdown})।`;
    }
    return `Your prescription says ${name} (${pattern}: ${breakdown}) is not scheduled for the ${slotName}.`;
  }

  if (language === "bn-IN") {
    return `আপনার প্রেসক্রিপশন অনুযায়ী ${name}-এর ডোজ ${pattern} (${breakdown}), তাই ${slotName}ে ${countText}টি নেবেন।`;
  }
  if (language === "hi-IN") {
    return `आपके पर्चे के अनुसार ${name} की खुराक ${pattern} (${breakdown}) है, इसलिए ${slotName} में ${countText} लें।`;
  }
  const unit = unitOf(medicine, slotCount);
  return `Your prescription says ${name} is ${pattern} (${breakdown}), so take ${countText} ${unit} at ${slotName}.`;
}

function formatExcessDoseRefusal(
  medicine: Medicine,
  amounts: readonly [number, number, number],
  slot: TimeSlot,
  language: Language,
): string {
  const name = labelOf(medicine);
  const pattern = `${formatAmount(amounts[0])}-${formatAmount(amounts[1])}-${formatAmount(amounts[2])}`;
  const slotName = askCopy(language).timesOfDay[slot];
  const slotCount = amounts[slot];
  const countText = formatAmount(slotCount);
  const breakdown = breakdownParts(amounts, language);

  if (language === "bn-IN") {
    return `না, ${slotName}ে ${countText}টির বেশি ${name} নেবেন না। আপনার প্রেসক্রিপশন অনুযায়ী ${pattern} (${breakdown}) লেখা আছে। নিশ্চিত হতে আপনার ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলুন।`;
  }
  if (language === "hi-IN") {
    return `नहीं, ${slotName} में ${countText} से ज़्यादा ${name} न लें। आपके पर्चे में ${pattern} (${breakdown}) लिखा है। पुष्टि के लिए अपने डॉक्टर या फार्मासिस्ट से पूछें।`;
  }
  const unit = unitOf(medicine, slotCount);
  return `No, do not take more than ${countText} ${unit} of ${name} at ${slotName}. Your prescription says ${pattern} (${breakdown}). Please confirm with your doctor or pharmacist.`;
}

function requestedAmount(question: string): number | null {
  const lowered = question.toLowerCase();
  if (/\bdouble\b|ডাবল|डबल/iu.test(lowered)) return 2;
  const digitMatch = lowered.match(/\b([2-9])\b/);
  if (digitMatch) return Number(digitMatch[1]);
  for (const [word, value] of Object.entries(WORD_NUMBERS)) {
    if (value >= 2 && new RegExp(`(?:^|[^\\p{L}])${word}(?:$|[^\\p{L}])`, "iu").test(lowered)) {
      return value;
    }
  }
  return null;
}

function singleSlotFrom(question: string): TimeSlot | null {
  const native = timesNamed(question);
  const matched: TimeSlot[] = [];
  for (const slot of [0, 1, 2] as const) {
    if (native[slot] || ROMANIZED_SLOTS[slot].test(question)) matched.push(slot);
  }
  return matched.length === 1 ? matched[0] : null;
}

/** Returns the single asked time slot (0=morning, 1=noon, 2=night), or null if ambiguous or not a time-of-day question. */
export function askedTimeSlot(question: string): TimeSlot | null {
  const normalized = question.normalize("NFC");
  if (
    asksToChange(normalized) ||
    asksPermission(normalized) ||
    asksForInformation(normalized) ||
    NON_SCHEDULE_INTENT.test(normalized)
  ) {
    return null;
  }
  return singleSlotFrom(normalized);
}

/** Deterministic strict refusal when asking to take more than the written dose at a time of day. */
function answerExcessDose(
  question: string,
  medicines: Medicine[],
  language: Language,
): CheckedAnswer | null {
  const normalized = question.normalize("NFC");
  if (NON_SCHEDULE_INTENT.test(normalized)) return null;
  const isPermission = asksPermission(normalized) || asksToChange(normalized) || PERMISSION_OR_CHANGE.test(normalized);
  if (!isPermission) return null;
  if (!EXCESS_DOSE_PATTERN.test(normalized)) return null;

  const slot = singleSlotFrom(normalized);
  if (slot === null) return null;

  const asked = requestedAmount(normalized);
  const { named } = medicinesAsked(normalized, medicines);
  const targetIndex = named.length === 1 ? named[0] : medicines.length === 1 ? 0 : null;
  if (targetIndex === null) return null;

  const medicine = medicines[targetIndex];
  const { amounts } = scheduleOf(medicine);
  if (!amounts) return null;

  const written = amounts[slot];
  if (asked !== null && asked <= written) return null;

  const text = formatExcessDoseRefusal(medicine, amounts, slot, language);
  const sources = sourceLines(medicines, [targetIndex]) ?? [];
  return {
    kind: "refusal",
    text,
    sources,
    parts: [{ source: "prescription", text, sources }],
  };
}

/** Deterministic prescription answer for a single time-of-day question, or null to fall through to the LLM. */
export function answerTimeOfDay(
  question: string,
  medicines: Medicine[],
  language: Language,
): CheckedAnswer | null {
  if (!medicines.length) return null;

  const excessRefusal = answerExcessDose(question, medicines, language);
  if (excessRefusal) return excessRefusal;

  const slot = askedTimeSlot(question);
  if (slot === null) return null;

  const { named } = medicinesAsked(question.normalize("NFC"), medicines);
  const candidates = named.length > 0 ? named : medicines.map((_, index) => index);
  const confirm = CHECK_WITH_PHARMACIST[language];

  // Specific medicine named: answer only for that medicine with the explicit slot count and breakdown.
  if (named.length === 1) {
    const index = named[0];
    const medicine = medicines[index];
    const { amounts } = scheduleOf(medicine);
    const sources = sourceLines(medicines, [index]) ?? [];
    if (!amounts) {
      const unclearText = `${UNCLEAR_NOTE[language](labelOf(medicine))} ${confirm}`;
      return {
        kind: "answer",
        text: unclearText,
        sources,
        parts: [{ source: "prescription", text: unclearText, sources }],
      };
    }
    const baseText = formatSingleSlotAnswer(medicine, amounts, slot, language);
    const text = `${baseText} ${confirm}`;
    return {
      kind: "answer",
      text,
      sources,
      parts: [{ source: "prescription", text: baseText, sources }],
    };
  }

  const matchingIndexes: number[] = [];
  const unclearNames: string[] = [];

  candidates.forEach((index) => {
    const medicine = medicines[index];
    const { amounts } = scheduleOf(medicine);
    if (!amounts) {
      const label = [medicine.name.value, medicine.strength.value].filter(Boolean).join(" ").trim();
      if (label) unclearNames.push(label);
      return;
    }
    if (amounts[slot] > 0) matchingIndexes.push(index);
  });

  if (matchingIndexes.length > 0) {
    const parts = paperParts(medicines, matchingIndexes, language);
    const sources = parts[0]?.sources ?? [];
    const baseText = parts[0]?.text ?? "";
    const text = [baseText, unclearNames.length ? UNCLEAR_NOTE[language](unclearNames.join(", ")) : "", confirm]
      .filter(Boolean)
      .join(" ");
    return {
      kind: "answer",
      text,
      sources,
      parts: [{ source: "prescription", text: baseText, sources }],
    };
  }

  // Never list medicines from other slots when the asked slot is empty.
  const allSources = sourceLines(medicines, candidates) ?? [];
  const text = [
    NO_MEDICINE_AT[language][slot],
    unclearNames.length ? UNCLEAR_NOTE[language](unclearNames.join(", ")) : "",
    confirm,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    kind: "answer",
    text,
    sources: allSources,
    parts: [{ source: "prescription", text, sources: allSources }],
  };
}

export { SLOT_NAMES };
