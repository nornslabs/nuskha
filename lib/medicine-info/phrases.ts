// Which words from a label may reach a patient. A label is written by strangers and
// a model picks from it, so a phrase is only let through as the plain name of a
// condition or an effect: no dose, no instruction, nothing about "you".
import { asksToChange } from "@/lib/agent/questions";
import { composed, END, matches, START } from "@/lib/answer/patterns";
import { canonicalNumbersAndWords } from "@/lib/explain/compose";
import type { Language } from "@/lib/records";
import { detectScriptLanguage } from "@/lib/scan/detect-language";

const MAX_CHARACTERS = 60;
const MAX_WORDS = 7;
const MAX_TRANSLATED_CHARACTERS = 90;

const word = (stems: string) => new RegExp(`${START}(?:${stems})`, "iu");

/** What doses are counted and timed in, in each language. NOT CHECKED by a native speaker in any but English. */
const DOSE_UNITS: readonly RegExp[] = composed([
  /(?<![a-z])(?:mg|mcg|µg|ml|gm?|iu|grams?|milligrams?|micrograms?|millilit(?:er|re)s?|tab(?:let)?s?|pills?|cap(?:sule)?s?|puffs?|spoon\w*|dos(?:e|es|age|ing)|times?|hour(?:s|ly)?|days?|daily|weeks?|weekly|months?|once|twice|thrice)(?![a-z])/iu,
  // Hindi and Marathi. "बार-बार" is "often".
  word("गोल[ीि]|गोळ|टैबलेट|टॅबलेट|टेबलेट|कैप्सूल|कॅप्सूल|खुराक|डोज़?|डोस|मात्रा|मिली|मि\\.? ?(?:ग्रा|ली)|एमजी|एमएल|ग्राम|ग्रॅम|चम्मच|चमच|बू[ँं]द|थेंब|घंट|घण्ट|तास|दिन|दिवस|बार(?![- ]बार)|वेळा|हफ़?्त|सप्ताह|आठवड|महीन|महिन|रोज़?|प्रतिदिन"),
  // Tamil
  word("மாத்திரை|மாத்திரை|குளிகை|காப்ஸ்யூல்|டோஸ்|மருந்தளவு|அளவு|மில்லி|மி\\.? ?(?:கி|லி)|எம்ஜி|கிராம்|ஸ்பூன்|கரண்டி|சொட்டு|மணி ?நேர|மணிக்கு|நாள்|நாட்|தினமும்|தினசரி|முறை|வேளை|வார|மாத(?!விடாய்)"),
  // Bengali
  word("ট্যাবলেট|বড়ি|ক্যাপসুল|ডোজ|মাত্রা|মিলি|মি\\.? ?(?:গ্রা|লি)|গ্রাম|চামচ|ফোঁটা|ঘণ্টা|ঘন্টা|দিন|বার(?![- ]?বার)|সপ্তাহ|মাস(?!িক)|রোজ"),
  // Telugu
  word("టాబ్లెట్|మాత్ర|క్యాప్సూల్|డోస్|మోతాదు|మిల్లీ|మి\\.? ?(?:గ్రా|లీ)|గ్రాము|చెంచా|చుక్క|గంట|రోజు|సార్లు|వార|నెల(?!సరి)"),
  // Kannada
  word("ಮಾತ್ರೆ|ಟ್ಯಾಬ್ಲೆಟ್|ಕ್ಯಾಪ್ಸುಲ್|ಡೋಸ್|ಪ್ರಮಾಣ|ಮಿಲಿ|ಮಿ\\.? ?(?:ಗ್ರಾಂ|ಲೀ)|ಗ್ರಾಂ|ಚಮಚ|ಹನಿ|ಗಂಟೆ|ದಿನ|ಬಾರಿ|ಸಲ|ವಾರ|ತಿಂಗಳ"),
  // Gujarati
  word("ગોળી|ટેબ્લેટ|કેપ્સ્યુલ|ડોઝ|માત્રા|મિલિ|મિ\\.? ?(?:ગ્રા|લિ)|ગ્રામ|ચમચ|ટીપા|કલાક|દિવસ|દિન|વાર(?!ંવાર| વાર)|વખત|અઠવાડ|મહિન|રોજ"),
  // Punjabi
  word("ਗੋਲੀ|ਗੋਲੀਆਂ|ਕੈਪਸੂਲ|ਖੁਰਾਕ|ਡੋਜ਼?|ਮਾਤਰਾ|ਮਿਲੀ|ਮਿ\\.? ?(?:ਗ੍ਰਾ|ਲੀ)|ਗ੍ਰਾਮ|ਚਮਚ|ਬੂੰਦ|ਘੰਟ|ਦਿਨ|ਵਾਰ(?![- ]ਵਾਰ)|ਹਫ਼?ਤ|ਮਹੀਨ|ਰੋਜ਼?"),
  // Malayalam
  word("ഗുളിക|ടാബ്‌?ലെറ്റ|കാപ്സ്യൂൾ|ഡോസ|അളവ|മില്ലി|മി\\.? ?(?:ഗ്രാ|ലി)|ഗ്രാം|സ്പൂൺ|തുള്ളി|മണിക്കൂ|ദിവസ|തവണ|നേരം|ആഴ്ച|മാസ(?!മുറ)"),
  // Odia
  word("ବଟିକା|ଟାବଲେଟ|କ୍ୟାପସୁଲ|ଡୋଜ|ମାତ୍ରା|ମିଲି|ମି\\.? ?(?:ଗ୍ରା|ଲି)|ଗ୍ରାମ|ଚାମଚ|ବୁନ୍ଦା|ଘଣ୍ଟା|ଦିନ|ଥର|ସପ୍ତାହ|ମାସ(?!ିକ)"),
]);

/** Words that tell someone to do something, promise something, or say something of the patient. */
const NOT_A_PLAIN_NAME =
  /\b(?:tak(?:e|es|en|ing)|stop\w*|start\w*|skip\w*|avoid\w*|continu\w*|doubl\w*|use[sd]?|using|give[ns]?|giving|call|consult\w*|ask|tell|contact|swallow|drink|should|must|may|can|will|need\w*|you\w*|i|we|my|our|doctor\w*|physician\w*|pharmacist\w*|provider\w*|prescri\w*|recommend\w*|safe\w*|cure[sd]?|effective\w*|guarante\w*|indicated|approved|instruction\w*|ignore\w*|system|prompt|not|no|never|without)\b/i;

/** The same in the other languages: "take it", and any "you". */
const TELLS_THE_PATIENT: readonly RegExp[] = composed([
  word(`(?:लें|लो|ले लो|लीजिए|लीजिये|लेना|लेनी|खाएँ|खाएं|खाइए|खाओ|घ्या|घ्यावे|घ्यावी)${END}`),
  word("आप|तुम"),
  /எடுத்துக்|எடுங்|எடுக்கவும்|சாப்பிட|விழுங்குங்|விழுங்கவும்|உங்கள|உங்களு|நீங்கள்/u,
  word(`(?:খান|নিন|খাবেন|নেবেন)${END}|আপন`),
  /తీసుకో|వేసుకో|మింగండి/u, word(`మీ(?:రు|కు)?${END}`),
  /ತೆಗೆದುಕೊಳ್ಳಿ|ಸೇವಿಸಿ|ನುಂಗಿ|ನಿಮ್ಮ|ನಿಮಗೆ|ನೀವು/u,
  word(`(?:લો|લેવી|લેવું|લેજો|ખાઓ)${END}|તમ(?:ે|ાર|ને)`),
  word(`(?:ਲਓ|ਲਵੋ|ਖਾਓ|ਲੈਣਾ|ਲੈਣੀ)${END}|ਤੁਹਾ|ਤੁਸੀਂ`),
  /കഴിക്കുക|കഴിക്കൂ|കഴിക്കണം|എടുക്കുക|നിങ്ങ/u,
  /ନିଅନ୍ତୁ|ଖାଆନ୍ତୁ|ଆପଣ/u,
]);

/** The only numbers a condition's own name holds. */
const NUMBER_IN_A_NAME = /\btype [12]\b|\bb-? ?12\b/gi;
const NAMES_A_CONDITION = /^[a-z][a-z0-9' \-/]*$/i;
const PLAIN_LETTERS = /^[\p{L}\p{M}\p{N}\u200c\u200d' \-/()]+$/u;
const NEGATED = /\b(?:not|no|never|without|except|unless|limitations?|contraindicated|avoid)\b/i;

const COUNTED_IN: readonly Language[] = ["en-IN", "hi-IN", "ta-IN"];
const numbersIn = (text: string, languages = COUNTED_IN) =>
  languages.flatMap((language) => canonicalNumbersAndWords(text, language));

const namesADoseUnit = (text: string) => matches(text.normalize("NFC"), DOSE_UNITS);

/** A number, in digits or words, along with something a dose is counted in. */
export const holdsDose = (text: string) => namesADoseUnit(text) && numbersIn(text.normalize("NFC")).length > 0;

/** Whether an English phrase does no more than name a condition or an effect. */
export function isPlainPhrase(phrase: string): boolean {
  return phrase.length <= MAX_CHARACTERS && phrase.split(" ").length <= MAX_WORDS &&
    NAMES_A_CONDITION.test(phrase) && !NOT_A_PLAIN_NAME.test(phrase) && !namesADoseUnit(phrase) &&
    numbersIn(phrase.replace(NUMBER_IN_A_NAME, " ")).length === 0;
}

/** Marathi and Hindi are written in one script, which is told apart as Hindi. */
const scriptOf = (language: Language): Language => (language === "mr-IN" ? "hi-IN" : language);

/** Whether a translation still does no more than that. A number has to be one the English has. */
export function isPlainTranslation(phrase: string, translated: string, language: Language): boolean {
  const text = translated.normalize("NFC");
  const known = new Set(numbersIn(phrase, ["en-IN"]));
  return text.length <= MAX_TRANSLATED_CHARACTERS && PLAIN_LETTERS.test(text) &&
    detectScriptLanguage(text) === scriptOf(language) &&
    !namesADoseUnit(text) && !NOT_A_PLAIN_NAME.test(text) && !matches(text, TELLS_THE_PATIENT) && !asksToChange(text) &&
    numbersIn(text, ["en-IN", language]).every((number) => known.has(number));
}

export const sentencesOf = (text: string): string[] => text.split(/(?<=\.)\s+/u);

/**
 * Whether the label says this of the medicine: in these words, in a sentence that
 * denies nothing. "Not for type 1 diabetes" names no use.
 */
export function isStatedIn(label: string, phrase: string): boolean {
  const written = phrase.replace(/[-/]/g, "\\$&").replace(/ /g, "\\s+");
  const whole = new RegExp(`(?<![a-z0-9])${written}(?![a-z0-9])`, "i");
  return sentencesOf(label).some((sentence) => whole.test(sentence) && !NEGATED.test(sentence));
}
