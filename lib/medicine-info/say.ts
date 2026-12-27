// General information in the app's own sentences, in the patient's language.
import "server-only";
import type { Language } from "@/lib/records";
import { translate } from "@/lib/sarvam/calls";
import { lookupCopy } from "./copy";
import type { MedicineInfo } from "./lookup";
import { isPlainPhrase, isPlainTranslation } from "./phrases";

export type Topic = keyof MedicineInfo;

/** Null when the translation cannot be read out. Rejects when there is no translator. */
async function inLanguage(phrase: string, language: Language): Promise<string | null> {
  if (language === "en-IN") return phrase;
  const reply = await translate({ input: phrase, source_language_code: "en-IN", target_language_code: language });
  const translated = reply.translated_text.normalize("NFC").replace(/[.।\s]+$/u, "").trim();
  return isPlainTranslation(phrase, translated, language) ? translated : null;
}

/** What survives of these phrases. Rejects when none does because the translator is down. */
async function sayable(phrases: readonly string[], language: Language): Promise<string[]> {
  const results = await Promise.allSettled(phrases.filter(isPlainPhrase).map((phrase) => inLanguage(phrase, language)));
  const said = results.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
  const failure = results.find((result) => result.status === "rejected");
  if (!said.length && failure) throw failure.reason;
  return [...new Set(said)];
}

/** One sentence for each topic there is something to say about, or null for none. */
export async function sayInfo(name: string, info: MedicineInfo, topics: readonly Topic[], language: Language): Promise<string | null> {
  const copy = lookupCopy(language);
  const sentences = await Promise.all(topics.map(async (topic) => {
    const phrases = await sayable(info[topic], language);
    return phrases.length ? copy[topic](name, phrases.join(", ")) : null;
  }));
  return sentences.filter(Boolean).join(" ") || null;
}
