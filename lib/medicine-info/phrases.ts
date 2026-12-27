// Which words the app may read out around general information: a name as the paper
// writes it, and what the translator makes of a listed term. Neither may hold a dose,
// an instruction or a whole sentence.
import { composed, END, matches, START } from "@/lib/answer/patterns";
import { canonicalNumbersAndWords } from "@/lib/explain/compose";
import { timesOfDayIn } from "@/lib/explain/facts";
import { foodTiming } from "@/lib/food-words";
import { languageSchema, type Language } from "@/lib/records";
import { detectScriptLanguage } from "@/lib/scan/detect-language";

const MAX_NAME_CHARACTERS = 80;
const MAX_TRANSLATED_CHARACTERS = 90;
const MAX_TRANSLATED_WORDS = 9;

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
const INSTRUCTION =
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

/**
 * What makes a translation more than the name of a condition: the medicine, a doctor
 * or a hospital is in it, or it ends as an instruction or a sentence does.
 * NOT CHECKED by a native speaker.
 */
const MORE_THAN_A_NAME: readonly RegExp[] = composed([
  // Hindi and Marathi
  word("दवा|औषध|डॉक्टर|डाक्टर|अस्पताल|रुग्णाल|हॉस्पिटल|इंसुलिन"),
  word(`(?:कर|दे|ले|खा|पी|जा|रख|छोड़|फेंक|बता|बुला|मिल|रोक|रह|हो|लगा|आ|बढ़ा|घटा)?(?:ें|ें|एँ|एं|ो|ओ|इए|इये|िए|िये|ियो)${END}\\s*$`),
  word(`(?:करो|दो|लो|पियो|पीयो|रहो|जाओ|दीजिए|कीजिए|चाहिए|है|हैं|था|थी|थे|नहीं|मत|करा|द्या|घ्या|खा|जा|टाका|फेका|थांबा|सांगा|आहे|आहेत|नाही|नका)${END}\\s*$`),
  // Tamil
  /மருந்த|மருந்து|மருத்துவ|டாக்டர்|இன்சுலின்|(?:வும்|ங்கள்|ங்க|ாதே|ாதீர்|ேண்டும்|ள்ளது|க்கிறது|ல்லை|ல்ல)\s*$/u,
  word(`(?:குடி|எடு|நிறுத்து|போ|செய்|சாப்பிடு|கொடு|வா|உண்டு)${END}\\s*$`),
  // Bengali
  word("ওষুধ|ঔষধ|ডাক্তার|হাসপাতাল|ইনসুলিন"), /(?:ুন|বেন|াও)\s*$/u, word(`(?:খান|যান|দিন|নিন|আছে|নেই|নয়)${END}\\s*$`),
  // Telugu
  word("మందు|ఔషధ|డాక్టర్|వైద్యు|ఆసుపత్రి|ఇన్సులిన్"), /(?:ండి|ాలి|ఉంది|లేదు|కాదు)\s*$/u,
  // Kannada
  word("ಔಷಧ|ಮದ್ದು|ವೈದ್ಯ|ಡಾಕ್ಟರ್|ಆಸ್ಪತ್ರೆ|ಇನ್ಸುಲಿನ್"), /(?:ಿರಿ|ಮಾಡಿ|ಕೊಳ್ಳಿ|ಬಿಡಿ|ಹೋಗಿ|ಹೇಳಿ|ನೀಡಿ|ಬೇಕು|ಇದೆ|ಇಲ್ಲ|ಅಲ್ಲ)\s*$/u,
  // Gujarati
  word("દવા|ઔષધ|ડૉક્ટર|ડોક્ટર|હોસ્પિટલ|ઇન્સ્યુલિન"),
  word(`(?:કરો|લો|દો|આપો|ફેંકો|જાઓ|જાવ|પીઓ|ખાઓ|છોડો|રહો|રાખો|કહો|જોઈએ|છે|નથી|નહીં)${END}\\s*$`),
  // Punjabi
  word("ਦਵਾ|ਡਾਕਟਰ|ਹਸਪਤਾਲ|ਇਨਸੁਲਿਨ"), /(?:ੋ|ਓ|ਚਾਹੀਦਾ|ਚਾਹੀਦੀ|ਹੈ|ਹਨ|ਨਹੀਂ)\s*$/u,
  // Malayalam
  word("മരുന്ന|ഔഷധ|ഡോക്ടർ|ആശുപത്രി|ഇൻസുലിൻ"), /(?:ുക|ൂ|ക്കണം|യ്യണം|വേണം|ഉണ്ട്|ുണ്ട്|ില്ല|ല്ല)\s*$/u,
  // Odia
  word("ଔଷଧ|ଡାକ୍ତର|ହସ୍ପିଟାଲ|ଇନସୁଲିନ"), /(?:ନ୍ତୁ|ଅଛି|ନାହିଁ|ନୁହେଁ|ଉଚିତ)\s*$/u,
]);

const PLAIN_LETTERS = /^[\p{L}\p{M}\p{N}\u200c\u200d' \-/()]+$/u;
const LATIN = /\p{Script=Latin}/u;
/** Its only digits are part of a word, as in B12. */
const NAME_LETTERS = /^(?:(?<=\p{L})\p{N}{1,2}(?!\p{N})|[\p{L}\p{M}\u200c\u200d'’ .+&,/()-])+$/u;

/** When and how it is to be taken, as doctors write it beside a name. */
const SCHEDULE =
  /\b(?:od|bd|bid|tds|tid|qid|qds|hs|sos|prn|stat|ac|pc|x|half|quarter|at|for|if|when|before|after|morning|noon|evening|night|bedtime|breakfast|lunch|dinner|food|meals?|milk|water|increas\w*|reduc\w*|decreas\w*)\b/i;
const saysWhen = (text: string) =>
  SCHEDULE.test(text) || foodTiming(text) !== null || languageSchema.options.some((language) => timesOfDayIn(text, language).some(Boolean));

const COUNTED_IN: readonly Language[] = ["en-IN", "hi-IN", "ta-IN"];
const numbersIn = (text: string, languages = COUNTED_IN) =>
  languages.flatMap((language) => canonicalNumbersAndWords(text, language));

const namesADoseUnit = (text: string) => matches(text.normalize("NFC"), DOSE_UNITS);

/** A number, in digits or words, along with something a dose is counted in. */
export const holdsDose = (text: string) => namesADoseUnit(text) && numbersIn(text.normalize("NFC")).length > 0;

const instructs = (text: string) => INSTRUCTION.test(text) || matches(text, TELLS_THE_PATIENT);

/** Whether what the paper has as a name is no more than that. "Metformin 2 tablets daily" is not. */
export const isPlainName = (name: string): boolean =>
  name.length > 0 && name.length <= MAX_NAME_CHARACTERS && NAME_LETTERS.test(name) &&
  !namesADoseUnit(name) && !instructs(name) && !saysWhen(name) &&
  numbersIn(name.replace(/(?<=\p{L})\p{N}{1,2}/gu, "")).length === 0;

/** Marathi and Hindi are written in one script, which is told apart as Hindi. */
const scriptOf = (language: Language): Language => (language === "mr-IN" ? "hi-IN" : language);

/** Whether the translation of a listed term is itself no more than a name. A number has to be one the English has. */
export function isPlainTranslation(term: string, translated: string, language: Language): boolean {
  const text = translated.normalize("NFC");
  const known = new Set(numbersIn(term, ["en-IN"]));
  return text.length <= MAX_TRANSLATED_CHARACTERS && text.split(/\s+/u).length <= MAX_TRANSLATED_WORDS &&
    PLAIN_LETTERS.test(text) && !LATIN.test(text) && detectScriptLanguage(text) === scriptOf(language) &&
    !namesADoseUnit(text) && !instructs(text) && !matches(text, MORE_THAN_A_NAME) &&
    numbersIn(text, ["en-IN", language]).every((number) => known.has(number));
}
