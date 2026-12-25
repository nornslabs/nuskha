// Stands in for the server's answers on sample data.
import { askCopy } from "@/lib/answer/copy";
import type { Language, Medicine } from "@/lib/records";

/** What a sample "hears" when asked by voice. */
export const SAMPLE_QUESTION = "Can I take two tablets?";

const ON_PAPER = /food|how many days|how long|how often/i;

/** A medicine's own sentence when the question names it, otherwise the refusal (S7). */
export function sampleAnswer(medicines: readonly Medicine[], language: Language, question: string) {
  const asked = question.toLowerCase();
  const medicine = ON_PAPER.test(question)
    ? medicines.find(({ name }) => name.value && asked.includes(name.value.toLowerCase()))
    : undefined;
  const { name, originalLine, spokenSentence } = medicine ?? {};

  if (!name?.value || !originalLine?.value || !spokenSentence) {
    return { text: askCopy(language).refusal, language, sources: [] };
  }
  return { text: spokenSentence, language, sources: [{ medicine: name.value, originalLine: originalLine.value }] };
}
