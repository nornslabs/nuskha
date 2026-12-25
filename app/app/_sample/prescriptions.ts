// Sample data for the screens, in the shapes of the product rules.
import { askCopy } from "@/lib/answer/copy";
import type { Language, Medicine, Message, SavedPrescription } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { amoxicillin, metformin, pantoprazole, paracetamol, telmisartan } from "./medicines";

/** One question asked about the sample, and its answer. */
function asked(question: string, answer: string, originalLine: string | null, spoken = false): Message[] {
  return [
    { sender: "patient", text: question, spoken, grounded: false, originalLine: null, clipPath: null },
    { sender: "nuskha", text: answer, spoken: false, grounded: originalLine !== null, originalLine, clipPath: null },
  ];
}

const messages: Message[] = [
  ...asked("Is Pantoprazole before food?", "Yes. One tablet every morning, before food.", pantoprazole.originalLine.value, true),
  ...asked("How many days for Metformin?", "30 days.", metformin.originalLine.value),
  ...asked("Can I take two tablets?", askCopy("en-IN").refusal, null),
];

function prescription(id: string, medicines: Medicine[], changes: Partial<SavedPrescription> = {}): SavedPrescription {
  const summary = `Here is what your prescription says about ${medicines.length === 1 ? "your medicine" : "your medicines"}.`;
  return {
    id: `sample-${id}`,
    createdAt: "2026-12-25T10:30:00.000Z",
    secretHash: "sample",
    person: "Mom",
    language: "en-IN",
    status: "ready",
    medicines,
    summary,
    explanationSummary: summary,
    safetyLine: TEXT.safetyLine,
    notSurePrescription: false,
    photoPath: null,
    messages: [],
    ...changes,
  };
}

/** One medicine per language sample, said in that language (R3.12). */
function inLanguage(language: Language, explanationSummary: string, spokenSentence: string) {
  return prescription(language, [{ ...metformin, spokenSentence }], { language, explanationSummary });
}

const three = [pantoprazole, metformin, telmisartan];
const fifteen = Array.from({ length: 15 }, (_, index) => [...three, paracetamol, amoxicillin][index % 5]);

export const SAMPLE = {
  three: prescription("three", three, { messages }),
  one: prescription("one", [metformin], { person: "Dad" }),
  none: prescription("none", []),
  fifteen: prescription("fifteen", fifteen),
  /** Times a day as text, and only when needed. */
  withoutBoxes: prescription("without-boxes", [amoxicillin, paracetamol], { person: "Me" }),
  notSure: prescription("not-sure", [telmisartan], { notSurePrescription: true }),
  reading: prescription("reading", [], { status: "reading", summary: null, explanationSummary: null }),
  hindiAnswers: prescription("hindi-answers", [metformin], {
    language: "hi-IN",
    messages: asked("क्या मैं दो गोली ले सकता हूँ?", askCopy("hi-IN").refusal, null),
  }),
  hindi: inLanguage("hi-IN", "1 दवा।", "Metformin 500 mg की एक गोली सुबह और रात को, खाने के बाद, 30 दिन तक लें।"),
  tamil: inLanguage(
    "ta-IN",
    "1 மருந்து.",
    "Metformin 500 mg மாத்திரை ஒன்றை காலையிலும் இரவிலும், உணவுக்குப் பிறகு, 30 நாட்கள் எடுக்கவும்.",
  ),
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** The saved prescriptions, newest first: saved just now, a day ago and a week ago. */
export function savedSample(now: Date): SavedPrescription[] {
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS).toISOString();
  return [
    { ...SAMPLE.three, createdAt: ago(0) },
    { ...SAMPLE.one, createdAt: ago(1), medicines: [metformin, pantoprazole] },
    { ...SAMPLE.withoutBoxes, createdAt: ago(7), medicines: [amoxicillin] },
  ];
}
