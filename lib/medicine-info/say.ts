// General information in the app's own sentences, in the patient's language.
import "server-only";
import { errorCode } from "@/lib/errors";
import type { Language } from "@/lib/records";
import { translate } from "@/lib/sarvam/calls";
import { lookupCopy } from "./copy";
import type { MedicineInfo } from "./lookup";
import { isPlainTranslation } from "./phrases";
import { plainTerm, type Topic } from "./terms";

/** Null when the translation cannot be read out. Rejects when there is no translator. */
async function inLanguage(phrase: string, language: Language): Promise<string | null> {
  if (language === "en-IN") return phrase;
  const reply = await translate({ input: phrase, source_language_code: "en-IN", target_language_code: language });
  const translated = reply.translated_text.normalize("NFC").replace(/[.।\s]+$/u, "").trim();
  return isPlainTranslation(phrase, translated, language) ? translated : null;
}

/** What survives of these terms. Rejects when none does because the translator is down. */
async function sayable(topic: Topic, phrases: readonly string[], language: Language): Promise<string[]> {
  // Checked again, since what was kept may be from before a term was taken off the list.
  const terms = [...new Set(phrases.map((phrase) => plainTerm(topic, phrase)).filter((term) => term !== null))];
  const results = await Promise.allSettled(terms.map((term) => inLanguage(term, language)));
  const said = results.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
  const failures = results.filter((result) => result.status === "rejected");
  const refused = results.length - said.length - failures.length;
  if (failures.length) console.error(`medicine-info: ${failures.length} translations failed (${errorCode(failures[0].reason)})`);
  if (refused) console.warn(`medicine-info: ${refused} translations refused`);
  if (!said.length && failures.length) throw failures[0].reason;
  return [...new Set(said)];
}

/** One sentence for each topic there is something to say about, or null for none. */
export async function sayInfo(name: string, info: MedicineInfo, topics: readonly Topic[], language: Language): Promise<string | null> {
  const copy = lookupCopy(language);
  const sentences = await Promise.all(topics.map(async (topic) => {
    const phrases = await sayable(topic, info[topic], language);
    return phrases.length ? copy[topic](name, phrases.join(", ")) : null;
  }));
  return sentences.filter(Boolean).join(" ") || null;
}
