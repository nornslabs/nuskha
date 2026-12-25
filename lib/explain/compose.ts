import { z } from "zod";
import type { Language, Medicine } from "@/lib/records";
import { explain } from "@/lib/sarvam/calls";
import { SYSTEM_PROMPTS } from "@/lib/prompts";
import { EXPLANATION_COPY } from "./copy";

const responseSchema = z.strictObject({
  summary: z.string().min(1),
  medicines: z.array(z.strictObject({ name: z.string(), sentence: z.string().min(1) })),
});

export type Explanation = z.infer<typeof responseSchema>;

const UNCLEAR_WORDS: Record<Language, string[]> = {
  "en-IN": ["unclear", "not clear", "not written", "confirm", "pharmacist"],
  "hi-IN": ["स्पष्ट नहीं", "लिखा नहीं", "पुष्टि", "फार्मासिस्ट"],
  "bn-IN": ["স্পষ্ট নয়", "লেখা নেই", "নিশ্চিত", "ফার্মাসিস্ট"],
  "mr-IN": ["स्पष्ट नाही", "लिहिलेले नाही", "खात्री", "फार्मासिस्ट"],
  "ta-IN": ["தெளிவாக இல்லை", "எழுதப்படவில்லை", "உறுதிப்படுத்த", "மருந்தாளர்"],
  "te-IN": ["స్పష్టంగా లేదు", "రాయలేదు", "నిర్ధారించ", "ఫార్మసిస్ట్"],
  "kn-IN": ["ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ", "ಬರೆಯಲಾಗಿಲ್ಲ", "ಖಚಿತಪಡಿಸ", "ಔಷಧಿಕಾರ"],
  "gu-IN": ["સ્પષ્ટ નથી", "લખેલી નથી", "ખાતરી", "ફાર્માસિસ્ટ"],
  "pa-IN": ["ਸਾਫ਼ ਨਹੀਂ", "ਲਿਖੀ ਨਹੀਂ", "ਪੱਕੀ", "ਫਾਰਮਾਸਿਸਟ"],
  "ml-IN": ["വ്യക്തമല്ല", "എഴുതിയിട്ടില്ല", "ഉറപ്പാക്കുക", "ഫാർമസിസ്റ്റ്"],
  "od-IN": ["ସ୍ପଷ୍ଟ ନୁହେଁ", "ଲେଖା ନାହିଁ", "ନିଶ୍ଚିତ", "ଫାର୍ମାସିଷ୍ଟ"],
};

const ZERO_DIGITS = [
  0x0030, 0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66,
  0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20, 0x1040,
  0x1090, 0x17e0, 0x1810, 0xff10,
];

const NUMBER_WORDS: Partial<Record<Language, Record<string, number>>> = {
  "en-IN": {
    zero: 0, one: 1, once: 1, two: 2, twice: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  },
  "hi-IN": {
    "शून्य": 0, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5,
    "पाँच": 5, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
    "ग्यारह": 11, "बारह": 12, "तेरह": 13, "चौदह": 14, "पंद्रह": 15,
    "पन्द्रह": 15, "सोलह": 16, "सत्रह": 17, "अठारह": 18, "उन्नीस": 19,
    "बीस": 20, "तीस": 30, "चालीस": 40, "पचास": 50, "साठ": 60,
    "सत्तर": 70, "अस्सी": 80, "नब्बे": 90,
  },
  "ta-IN": {
    "பூஜ்ஜியம்": 0, "பூச்சியம்": 0, "ஒரு": 1, "ஒன்று": 1, "இரு": 2,
    "இரண்டு": 2, "மூன்று": 3, "நான்கு": 4, "ஐந்து": 5, "ஆறு": 6,
    "ஏழு": 7, "எட்டு": 8, "ஒன்பது": 9, "பத்து": 10, "பதினொன்று": 11,
    "பன்னிரண்டு": 12, "பதின்மூன்று": 13, "பதினான்கு": 14, "பதினைந்து": 15,
    "பதினாறு": 16, "பதினேழு": 17, "பதினெட்டு": 18, "பத்தொன்பது": 19,
    "இருபது": 20, "முப்பது": 30, "நாற்பது": 40, "ஐம்பது": 50,
    "அறுபது": 60, "எழுபது": 70, "எண்பது": 80, "தொண்ணூறு": 90,
  },
};

function canonicalNumbers(text: string): string[] {
  const ascii = Array.from(text, (character) => {
    const point = character.codePointAt(0)!;
    const start = ZERO_DIGITS.find((zero) => point >= zero && point <= zero + 9);
    return start === undefined ? character : String(point - start);
  }).join("");
  return ascii.match(/\p{N}+(?:[.,/:–-]\p{N}+)*/gu) ?? [];
}

function canonicalNumbersAndWords(text: string, language: Language): string[] {
  const values = canonicalNumbers(text);
  const words = NUMBER_WORDS[language];
  if (!words) return values;
  const tokens = text.toLocaleLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const value = words[token];
    if (value === undefined) continue;

    if (language === "en-IN" && value >= 20 && value < 100 && value % 10 === 0) {
      let unitIndex = index + 1;
      if (tokens[unitIndex] === "and") unitIndex += 1;
      const unit = words[tokens[unitIndex]];
      if (unit !== undefined && unit >= 1 && unit <= 9) {
        values.push(String(value + unit));
        index = unitIndex;
        continue;
      }
    }

    values.push(String(value));
  }
  return values;
}

function sentenceCount(text: string): number {
  return text.split(/[.!?।]+/u).map((sentence) => sentence.trim()).filter(Boolean).length;
}

function containsValue(text: string, value: string): boolean {
  return text.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase());
}

function safeText(output: Explanation, medicines: Medicine[], language: Language): boolean {
  if (output.medicines.length !== medicines.length || sentenceCount(output.summary) > 3) return false;
  const sourceNumbers = new Set(canonicalNumbersAndWords(JSON.stringify(medicines), language));
  const allText = [
    output.summary,
    ...output.medicines.map((item) => item.sentence.replace(item.name, " ")),
  ];
  if (allText.some((text) => canonicalNumbersAndWords(text, language).some((number) => !sourceNumbers.has(number)))) return false;

  return medicines.every((medicine, index) => {
    const item = output.medicines[index];
    if (item.name !== (medicine.name.value ?? "") || sentenceCount(item.sentence) > 3) return false;
    if (item.name && !containsValue(item.sentence, item.name)) return false;

    const uncertain = [medicine.name, medicine.strength, medicine.form, medicine.dose, medicine.frequency, medicine.foodTiming, medicine.days, medicine.otherInstructions]
      .some((field) => field.state !== "ok");
    const hasUncertainty = UNCLEAR_WORDS[language].some((word) => item.sentence.toLocaleLowerCase().includes(word.toLocaleLowerCase()));
    if (uncertain && !hasUncertainty) return false;

    const uncertainValues = [medicine.name, medicine.strength, medicine.form, medicine.dose, medicine.frequency, medicine.foodTiming, medicine.days, medicine.otherInstructions]
      .filter((field) => field.state !== "ok" && field.value !== null)
      .map((field) => String(field.value));
    return !uncertainValues.some((value) => containsValue(item.sentence, value) && !hasUncertainty);
  });
}

function fallbackMedicine(medicine: Medicine, language: Language): { name: string; sentence: string } {
  const copy = EXPLANATION_COPY[language];
  const name = medicine.name.value ?? "";
  const strength = medicine.strength.state === "ok" ? medicine.strength.value : null;
  const nameSentence = [name, strength].filter(Boolean).join(", ") || copy.uncertain;

  const actions: string[] = [];
  if (medicine.dose.state === "ok" && medicine.dose.value) actions.push(medicine.dose.value);
  if (medicine.form.state === "ok" && medicine.form.value) actions.push(medicine.form.value);
  if (medicine.whenNeeded.state === "ok" && medicine.whenNeeded.value) actions.push(copy.whenNeeded);
  else if (medicine.timesPerDay.state === "ok" && medicine.timesPerDay.value !== null) {
    actions.push(copy.timesPerDay(medicine.timesPerDay.value));
  }
  if (medicine.foodTiming.state === "ok" && medicine.foodTiming.value) {
    actions.push(medicine.foodTiming.value.toLocaleLowerCase() === "before" ? copy.beforeFood : copy.afterFood);
  }
  if (medicine.otherInstructions.state === "ok" && medicine.otherInstructions.value) {
    actions.push(medicine.otherInstructions.value);
  }
  const actionSentence = actions.length
    ? `${copy.take} ${actions.join(", ")}.`
    : copy.uncertain;
  const duration = medicine.days.state === "ok" && medicine.days.value !== null
    ? copy.days(medicine.days.value)
    : copy.durationNotClear;
  const needsReview = [medicine.name, medicine.strength, medicine.form, medicine.dose, medicine.frequency, medicine.foodTiming, medicine.otherInstructions]
    .some((field) => field.state !== "ok");
  const closingSentence = `${duration}${needsReview ? `; ${copy.uncertain.replace(/[.!?।]+$/u, "")}` : ""}.`;

  return { name, sentence: `${nameSentence}. ${actionSentence} ${closingSentence}`.trim() };
}

export function fixedExplanation(medicines: Medicine[], language: Language): Explanation {
  const copy = EXPLANATION_COPY[language];
  if (medicines.length === 0) return { summary: copy.noMedicines, medicines: [] };
  return {
    summary: copy.summary,
    medicines: medicines.map((medicine) => fallbackMedicine(medicine, language)),
  };
}

function parseResponse(content: string | null | undefined): Explanation | null {
  if (!content) return null;
  try {
    const parsed = responseSchema.safeParse(JSON.parse(content));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function explainMedicines(medicines: Medicine[], language: Language): Promise<Explanation> {
  if (medicines.length === 0) return fixedExplanation([], language);

  let reason = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await explain({
      messages: [
        { role: "system", content: SYSTEM_PROMPTS.explain },
        {
          role: "user",
          content: JSON.stringify({ language, medicines, validationReason: reason || undefined }),
        },
      ],
      temperature: 0.2,
      reasoning_effort: null,
      response_format: { type: "json_object" },
      max_tokens: 1800,
    });
    const output = parseResponse(response.choices[0]?.message.content);
    if (output && safeText(output, medicines, language)) return output;
    reason = output ? "Preserve exact names and order, use no unsupported numbers, mark uncertain fields clearly, and keep each medicine to three sentences." : "Return the required JSON object.";
  }

  return fixedExplanation(medicines, language);
}
