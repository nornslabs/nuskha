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

function canonicalNumbers(text: string): string[] {
  const ascii = Array.from(text, (character) => {
    const point = character.codePointAt(0)!;
    const start = ZERO_DIGITS.find((zero) => point >= zero && point <= zero + 9);
    return start === undefined ? character : String(point - start);
  }).join("");
  return ascii.match(/\p{N}+(?:[.,/:–-]\p{N}+)*/gu) ?? [];
}

function sentenceCount(text: string): number {
  return text.split(/[.!?।]+/u).map((sentence) => sentence.trim()).filter(Boolean).length;
}

function containsValue(text: string, value: string): boolean {
  return text.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase());
}

function safeText(output: Explanation, medicines: Medicine[], language: Language): boolean {
  if (output.medicines.length !== medicines.length || sentenceCount(output.summary) > 3) return false;
  const sourceNumbers = new Set(canonicalNumbers(JSON.stringify(medicines)));
  const allText = [output.summary, ...output.medicines.map((item) => item.sentence)];
  if (allText.some((text) => canonicalNumbers(text).some((number) => !sourceNumbers.has(number)))) return false;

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
