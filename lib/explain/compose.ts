import { z } from "zod";
import { isAbsent, isUnclear } from "@/lib/field-state";
import type { Language, Medicine } from "@/lib/records";
import { explain } from "@/lib/sarvam/calls";
import { SYSTEM_PROMPTS } from "@/lib/prompts";
import { certainMedicine, readableMedicine, valuesOf } from "@/lib/readable";
import { fixedExplanation, writtenFrequency } from "./fallback";

export { fixedExplanation } from "./fallback";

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

export function canonicalNumbersAndWords(text: string, language: Language): string[] {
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

/** The numbers in `written`, and each part of one such as "1-0-1". */
export function supportedNumbers(written: string, language: Language): Set<string> {
  const numbers = canonicalNumbersAndWords(written, language);
  return new Set([...numbers, ...numbers.flatMap((number) => number.split(/[,–-]/))]);
}

function sentenceCount(text: string): number {
  return text.split(/[.!?।]+/u).map((sentence) => sentence.trim()).filter(Boolean).length;
}

function containsValue(text: string, value: string): boolean {
  return text.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase());
}

function safeText(output: Explanation, medicines: Medicine[], language: Language): boolean {
  if (output.medicines.length !== medicines.length || sentenceCount(output.summary) > 3) return false;
  // A number is only said where it was read with confidence: for one medicine
  // from its own line, and in the summary from any line.
  const supported = medicines.map((medicine) => supportedNumbers(valuesOf(certainMedicine(medicine)), language));
  const overall = new Set([...supported.flatMap((numbers) => [...numbers]), String(medicines.length)]);
  const unsupported = (text: string, numbers: ReadonlySet<string>) =>
    canonicalNumbersAndWords(text, language).some((number) => !numbers.has(number));
  if (unsupported(output.summary, overall)) return false;
  if (output.medicines.some((item, index) => unsupported(item.sentence.replace(item.name, " "), supported[index]))) return false;

  return medicines.every((medicine, index) => {
    const item = output.medicines[index];
    if (item.name !== (medicine.name.value ?? "") || sentenceCount(item.sentence) > 3) return false;
    if (item.name && !containsValue(item.sentence, item.name)) return false;

    const details = [medicine.name, medicine.strength, medicine.form, medicine.dose, medicine.frequency, medicine.foodTiming, medicine.days, medicine.otherInstructions];
    const needsWarning = details.some(isUnclear) || isAbsent(medicine.frequency) || isAbsent(medicine.days);
    const hasWarning = UNCLEAR_WORDS[language].some((word) => item.sentence.toLocaleLowerCase().includes(word.toLocaleLowerCase()));
    return !needsWarning || hasWarning;
  });
}

/**
 * The model is not shown details the paper never had, so it cannot warn about them,
 * nor any value that was not read with confidence, so it cannot say one.
 */
function writtenDetails(medicine: Medicine): Partial<Medicine> {
  return Object.fromEntries(Object.entries(certainMedicine(medicine)).filter(([key, value]) =>
    key !== "bbox" && (key === "frequency" || key === "days" || value === null || typeof value !== "object" || !("state" in value) || !isAbsent(value)),
  ));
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

/**
 * The model is never shown an unsure value, so it can only call it "unclear". Where
 * how often was read but is unsure, the fixed words say what was read instead.
 */
function sayingWhatWasRead(output: Explanation, medicines: Medicine[], language: Language): Explanation {
  if (!medicines.some(writtenFrequency)) return output;
  const fixed = fixedExplanation(medicines, language);
  return {
    summary: fixed.summary,
    medicines: output.medicines.map((item, index) => (writtenFrequency(medicines[index]) ? fixed.medicines[index] : item)),
  };
}

export async function explainMedicines(saved: Medicine[], language: Language): Promise<Explanation> {
  const medicines = saved.map(readableMedicine);
  if (medicines.length === 0) return fixedExplanation([], language);

  let reason = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await explain({
      messages: [
        { role: "system", content: SYSTEM_PROMPTS.explain },
        {
          role: "user",
          content: JSON.stringify({ language, medicines: medicines.map(writtenDetails), validationReason: reason || undefined }),
        },
      ],
      temperature: 0.2,
      reasoning_effort: null,
      response_format: { type: "json_object" },
      max_tokens: 1800,
    });
    const output = parseResponse(response.choices[0]?.message.content);
    if (output && safeText(output, medicines, language)) return sayingWhatWasRead(output, medicines, language);
    reason = output ? "Preserve exact names and order, use no unsupported numbers, mark uncertain fields clearly, and keep each medicine to three sentences." : "Return the required JSON object.";
  }

  return fixedExplanation(medicines, language);
}
