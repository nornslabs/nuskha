import type { Language } from "@/lib/records";
import { translate, transliterate } from "@/lib/sarvam/calls";
import type { PaperDetails } from "@/lib/scan/paper";
import { errorCode } from "@/lib/errors";

const SCRIPTS: Record<Language, string> = {
  "en-IN": "Latin", "hi-IN": "Devanagari", "mr-IN": "Devanagari", "bn-IN": "Bengali",
  "ta-IN": "Tamil", "te-IN": "Telugu", "kn-IN": "Kannada", "gu-IN": "Gujarati",
  "pa-IN": "Gurmukhi", "ml-IN": "Malayalam", "od-IN": "Oriya",
};

/** Whether any of a text is in the letters of `language`. */
export const inScript = (text: string, language: Language) =>
  new RegExp(`\\p{Script=${SCRIPTS[language]}}`, "u").test(text);

const languageOf = (text: string) => (Object.keys(SCRIPTS) as Language[]).find((other) => inScript(text, other));

/** A person's name in the letters of `language`, or null: a voice cannot say other letters well. */
async function spelt(name: string | null, language: Language): Promise<string | null> {
  if (!name || inScript(name, language)) return name;
  const source = languageOf(name);
  if (!source) return null;
  try {
    const to = async (input: string, from: Language, target: Language) =>
      (await transliterate({ input, source_language_code: from, target_language_code: target })).transliterated_text.trim();
    // Sarvam goes between an Indian language and English only, so two of them meet in English.
    const viaEnglish = source !== "en-IN" && language !== "en-IN";
    const written = viaEnglish ? await to(await to(name, source, "en-IN"), "en-IN", language) : await to(name, source, language);
    return written || null;
  } catch (error) {
    console.error(`explain: name left out (${errorCode(error)})`);
    return null;
  }
}

/** Whether words are in the letters of another Indian language, such as advice left untranslated. */
export function hasForeignScript(text: string, language: Language): boolean {
  return [...new Set(Object.values(SCRIPTS))]
    .filter((script) => script !== "Latin" && script !== SCRIPTS[language])
    .some((script) => new RegExp(`\\p{Script=${script}}`, "u").test(text));
}

/** The doctor's advice in `language`, or null: the model copies what it cannot read. */
async function translated(advice: string | null, language: Language): Promise<string | null> {
  if (!advice || inScript(advice, language)) return advice;
  const source = languageOf(advice);
  if (!source) return null;
  try {
    const reply = await translate({
      input: advice, source_language_code: source, target_language_code: language, model: "mayura:v1",
    });
    return reply.translated_text.trim() || null;
  } catch (error) {
    console.error(`explain: advice left out (${errorCode(error)})`);
    return null;
  }
}

export async function paperIn(paper: PaperDetails | undefined, language: Language): Promise<PaperDetails | undefined> {
  if (!paper) return undefined;
  const [patientName, doctorName, advice] = await Promise.all([
    spelt(paper.patientName, language), spelt(paper.doctorName, language), translated(paper.advice, language),
  ]);
  return { ...paper, patientName, doctorName, advice };
}
