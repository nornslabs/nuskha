import { speak } from "@/lib/sarvam/calls";
import type { SpeakRequest } from "@/lib/services/types";
import { describeError, timed, type TrialContext } from "./context";
import { writeOutput } from "./files";

/**
 * "Take one tablet after food, two times a day." Made up, not from a paper.
 * The translations are unreviewed: the listener should check them too.
 * Voices are from the product rules; for ml-IN and od-IN, Sarvam's suggestions.
 */
export const VOICE_TRIALS = [
  ["en-IN", "ishita_en_medical", "Take one tablet after food, two times a day."],
  ["hi-IN", "ritu_hi_medical", "खाना खाने के बाद एक गोली लें, दिन में दो बार।"],
  ["bn-IN", "roopa_bn_conversational", "খাবার পরে একটি ট্যাবলেট খান, দিনে দুইবার।"],
  ["mr-IN", "ishita_mr_conversational", "जेवणानंतर एक गोळी घ्या, दिवसातून दोन वेळा."],
  ["ta-IN", "gokul_ta_narration", "உணவுக்குப் பிறகு ஒரு மாத்திரை எடுத்துக்கொள்ளுங்கள், ஒரு நாளைக்கு இரண்டு முறை."],
  ["te-IN", "kavitha_te_conversation", "భోజనం తర్వాత ఒక మాత్ర వేసుకోండి, రోజుకు రెండుసార్లు."],
  ["kn-IN", "chaitra_kn_conversation", "ಊಟದ ನಂತರ ಒಂದು ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಿ, ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ."],
  ["gu-IN", "pooja_gu_conversational", "જમ્યા પછી એક ગોળી લો, દિવસમાં બે વાર."],
  ["pa-IN", "anand_pa_conversation", "ਖਾਣੇ ਤੋਂ ਬਾਅਦ ਇੱਕ ਗੋਲੀ ਲਓ, ਦਿਨ ਵਿੱਚ ਦੋ ਵਾਰ।"],
  ["ml-IN", "sreejith_ml_customer", "ഭക്ഷണത്തിന് ശേഷം ഒരു ഗുളിക കഴിക്കുക, ദിവസം രണ്ട് തവണ."],
  ["od-IN", "ipsita_or_customer", "ଖାଇବା ପରେ ଗୋଟିଏ ବଟିକା ନିଅନ୍ତୁ, ଦିନକୁ ଦୁଇଥର।"],
] as const;

export async function speakAllLanguages({ outputDir, log }: TrialContext): Promise<void> {
  const failed: string[] = [];
  for (const [language, speaker, text] of VOICE_TRIALS) {
    try {
      const { result, ms } = await timed(() =>
        // The Malayalam and Odia voices are newer than the SDK's list of names.
        speak({ text, language_code: language, speaker: speaker as SpeakRequest["speaker"] }),
      );
      const audio = Buffer.from(result.audios[0] ?? "", "base64");
      if (audio.length === 0) throw new Error("no audio came back");
      const path = await writeOutput(outputDir, `speak/${language}.wav`, audio);
      log(`speak: ${language} ${speaker} returned audio in ${ms}ms, saved to ${path}`);
    } catch (error) {
      failed.push(language);
      log(`speak: ${language} ${speaker} FAILED: ${describeError(error)}`);
    }
  }
  if (failed.length > 0) throw new Error(`no audio for ${failed.join(", ")}`);
}
