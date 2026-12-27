// What a question asks for, with NUSKHA_AGENT on. V1 keeps its own, narrower patterns.
//
// A question found here ends in "please consult your pharmacist". One that is missed
// is still safe: it is answered from the record, which never says yes or no.
// NOT CHECKED by a native speaker in any language but English.
import { composed, END, matches, MORE_OF_IT, PERMISSION, START, WHEN_OR_HOW } from "@/lib/answer/patterns";
import { canonicalNumbersAndWords } from "@/lib/explain/compose";
import type { Topic } from "@/lib/medicine-info/terms";
import type { Language } from "@/lib/records";

const word = (stems: string) => new RegExp(`${START}(?:${stems})`, "iu");

const EN_DOSE = "(?:(?:the|my|her|his|their|our|this|a) )?(?:dose|dosage|amount|medicines?|medication|tablets?|pills?|it|them)\\b";

/** Stopping, skipping, missing or changing a dose, whoever it is for. */
const CHANGE: readonly RegExp[] = composed([
  /\b(?:stop|stops|stopping|stopped|skip|skips|skipping|skipped|quit|quits|quitting|missed|missing|discontinu\w*|double|doubling|halve|halving)\b/i,
  /\bmiss (?:a|an|the|my|her|his|one|it|this|that|today|tonight|dose|taking)\b/i,
  new RegExp(`\\b(?:change|changing|reduce|reducing|increase|increasing|lower|raise|adjust|cut|cut down|cut back|pause|leave out|give up)(?: on)? ${EN_DOSE}`, "i"),
  // Hindi. "छोड़कर" is "except for".
  word("बंद क|छोड़?(?!़?\\s?कर)|रोक (?:द|ल|सक)|रोकना|रोकनी|मिस |स्किप|भूल ग|दोगुन|दुगुन|डबल|बदल|(?:बढ़?ा|घटा) (?:द|ल|सक)"),
  /(?:खुराक|डोज़?|मात्रा|दवा|दवाई|गोली)[^।?]{0,15}(?:कम|ज़?्यादा) कर(?:ूँ|ूं|ू|ना|नी| द| ल| सक)/u,
  /(?:न|ना|नहीं) (?:लूँ|लूं|लू|लें|ले सक)/u,
  // Tamil
  /நிறுத்த|விட்டுவிட|விட்டுட|விட்டுறலா|தவிர்க்க|தவறவிட|மறந்து|ஸ்கிப்|மிஸ்|இரட்டி|குறைக்க(?:லா|ட்|வா)|குறைத்து|அதிகரிக்க(?:லா|ட்|வா)|கூட்டலா|மாற்றலா|மாற்றட்/u,
  // Bengali. "ছাড়া" is "without".
  word("বন্ধ|ছেড়ে|ছাড়(?!া)|বাদ দ|মিস|ভুলে গ|কমা(?:ব|তে|নো|ই)|বাড়া(?:ব|তে|নো|ই)|বদল|দ্বিগুণ|ডবল"),
  // Marathi. "सोडून" is "except for", and "सोडा" is soda.
  word("बंद|थांबव|सोड(?:ू|ल|ण|त)(?!न)|चुक(?:ल|व)|विसर(?:ल|ू)|वगळ|टाळ(?:ू|ल|ण)|कमी कर|वाढव|दुप्पट"),
  // Telugu
  word("ఆప(?:వ|ా|ు|ే|మ|క)|మాన(?:వ|ా|ే|ొ|ి|ు|క)|వదిలే|వదల|మిస్|మర్చిపో|మరిచిపో|తగ్గించ|పెంచ|మార్చ(?:వ|ా|ు)|రెట్టింపు|డబుల్"),
  // Kannada. "ಬಿಟ್ಟು ಬೇರೆ" is "other than".
  word("ನಿಲ್ಲಿಸ|ಬಿಡ|ಬಿಟ್ಟು(?!\\s*(?:ಬೇರೆ|ಉಳಿದ))|ತಪ್ಪಿ|ಮಿಸ್|ಮರೆತ|ಕಡಿಮೆ ಮಾಡ|ಹೆಚ್ಚು ಮಾಡ|ಹೆಚ್ಚಿಸ|ಬದಲಾಯಿಸ|ದುಪ್ಪಟ್ಟು|ಡಬಲ್"),
  // Gujarati. "છોડીને" is "except for".
  word("બંધ|છોડ(?!ીને)|રોકી|ચૂક|ભૂલી ગ|ઘટાડ|વધાર|ઓછ(?:ી|ું|ો) કર|બદલ|બમણ|ડબલ|મિસ"),
  // Punjabi. "ਛੱਡ ਕੇ" is "except for".
  word("ਬੰਦ|ਛੱਡ(?! ਕੇ)|ਰੋਕ|ਖੁੰਝ|ਮਿਸ|ਭੁੱਲ ਗ|ਘਟਾ|ਵਧਾ|ਘੱਟ ਕਰ|ਬਦਲ|ਦੁੱਗਣ|ਡਬਲ"),
  // Malayalam, with either spelling of "ർ"
  /നി(?:ർ|ര്|റു)ത്ത|ഒഴിവാക്ക|വിട്ടുകള|വിടാമോ|മുടക്ക|മുടങ്ങ|മറന്നു?പോ|കുറ(?:യ്)?ക്ക(?:ാ|ണ)|കൂട്ട(?:ാമ|ണ)|മാറ്റാമ|ഇരട്ടി|ഡബിൾ/u,
  // Odia
  word("ବନ୍ଦ|ଛାଡ଼?|ମିସ|ଭୁଲି ?ଗ|କମାଇ|କମେଇ|କମ କର|ବଢ଼?ାଇ|ବଦଳ|ଦୁଇଗୁଣ|ଡବଲ"),
]);

const EN_SOMEONE = "(?:i|we|he|she|they|it|my|our|her|his|the|mom|mum|mummy|mother|dad|papa|father|grandma|grandpa)";
const EN_MODAL = "(?:can|could|may|might|should|shall|must)(?:n['’]?t)?";

/** "May I?", "is it all right?", "do I have to?" */
const PERMISSION_IN_ENGLISH: readonly RegExp[] = [
  new RegExp(`\\b${EN_MODAL} ${EN_SOMEONE}\\b`, "i"),
  // Any name may follow at the start: "Can Asha take it?" But not "can you tell me".
  new RegExp(`^\\s*(?:(?:so|and|but|or|then|also|now|ok|okay|hi|hello|please|doctor) )*(?!may\\b)${EN_MODAL} (?!you\\b)`, "i"),
  /\b(?:allowed|permitted|permission)\b/i,
  /\b(?:is|would|will) (?:it|this|that) (?:be )?(?:ok|okay|safe|fine|alright|all right|bad|harmful|dangerous)\b/i,
  /\b(?:do|does) \w+(?: \w+)? (?:need|have) to\b/i,
  /\bwhat (?:if|happens if|will happen if)\b/i,
  /\b(?:don['’]?t|do not|does not|doesn['’]?t|without) tak(?:e|ing)\b/i,
];

const PERMISSION_IN_HINDI: readonly RegExp[] = composed([
  new RegExp(`${START}सक(?:ता|ती|ते|ूँ|ूं)${END}`, "u"),
  /^\s*क्या.*चाहिए/u,
  /(?:लेना|लेनी|खाना|देना|देनी) (?:ठीक|सही|सुरक्षित|ज़?रूरी)/u,
]);

const PERMISSION_IN_TAMIL: readonly RegExp[] = composed([/லாமா|ட்டுமா|முடியுமா|வேண்டுமா|கூடாதா|பரவாயில்லையா/u]);

/** In the languages whose words for a number, a time of day and food are all known. */
const PERMISSION_DEMO: readonly RegExp[] = [
  ...PERMISSION, ...PERMISSION_IN_ENGLISH, ...PERMISSION_IN_HINDI, ...PERMISSION_IN_TAMIL,
];

const PERMISSION_ELSEWHERE: readonly RegExp[] = composed([
  word("পারি|পারব|পারে|উচিত|(?:খাব|খাওয়া যাবে|নেব) কি"),
  word("शक(?:तो|ते|तात|ेन|ू)|चाल(?:ेल|तं|ते) का|(?:घेऊ|घ्यावी|घ्यावे|घ्यायला हवी|देऊ) का"),
  /వచ్చా|వచ్చునా|కూడదా|గలనా|గలమా|గలరా|వాలా(?![\p{L}\p{M}])|అవసరమా|పర్వాలేదా|ఫర్వాలేదా/u,
  /ಬಹುದ(?:ೇ|ಾ|ೆ)|ಬೇಕ(?:ೇ|ಾ)|ಸರಿಯ(?:ೇ|ಾ)|ಪರವಾಗಿಲ್ಲವ/u,
  word("શક(?:ું|ે|ાય|ીએ|ો)|જોઈએ"),
  word("ਸਕ(?:ਦ|ਾਂ)|ਚਾਹੀਦ|ਲਵਾਂ|ਲੈ ਲਾਂ"),
  /ാമോ|പറ്റുമോ|കഴിയുമോ|വേണോ|കുഴപ്പമുണ്ടോ/u,
  /ପାରି(?:ବି|ବେ|ବା|ବ)|ପାରେ|ଉଚିତ|(?:ନେବି|ଖାଇବି) କି/u,
]);

/** "When", "which", "how many": such a question asks what the paper says, not for leave. */
const ASKS_WHICH: readonly RegExp[] = composed([
  ...WHEN_OR_HOW,
  /\b(?:when|which|what(?! if| happens| will happen)|how)\b/i,
  /\bbefore or after\b/i,
  word("कब|कैसे|कौन|किस|किन|कितन|केव्हा|कधी|कस[ाेंी]|कोणत|किती|काय"),
  // "क्या" is "what" before a verb, and otherwise only makes a yes-or-no question.
  /क्या (?:दवा |दवाई |गोली )?(?:ले|लूँ|लूं|खा|कर|दूँ|दूं)|पहले या बाद/u,
  /எப்போ|எப்பொழுது|எப்ப|எப்படி|எந்த|எத்தனை|எவ்வளவு|என்ன/u,
  word("কখন|কবে|কীভাবে|কিভাবে|কোন|কত|কয়|কী (?:খা|ওষুধ|কর)"),
  word("ఎప్పుడు|ఎలా|ఏ |ఏమి|ఏం|ఎన్ని|ఎంత"),
  word("ಯಾವ|ಹೇಗೆ|ಎಷ್ಟು|ಏನು"),
  word("ક્યારે|કેવી|કેમ|કઈ|કયા|કયું|કેટલ|શું (?:લેવ|ખાવ|કરવ)"),
  word("ਕਦੋਂ|ਕਿਵੇਂ|ਕਿਹੜ|ਕਿੰਨ|ਕਿਸ|ਕੀ (?:ਲੈਣ|ਖਾਣ|ਕਰਨ)"),
  word("എപ്പോ|എങ്ങനെ|ഏത|എത്ര|എന്ത"),
  word("କେବେ|କେତେ|କିପରି|କେମିତି|କେଉଁ|କଣ|କ'ଣ"),
]);

/** The most they may take, which "2 times a day" does not say. */
const ASKS_HOW_MUCH_IS_ALLOWED = /\bhow (?:many|much)\b.*\b(?:can|could|may) /i;

/** What a medicine is for, which the paper does not say. */
const PURPOSE: readonly RegExp[] = composed([
  /\bwhat (?:is|are) (?!.*\b(?:days?|weeks?|dos(?:e|es|age)|timings?|times?)\b)[^.?!,;]{1,60} for(?=\s*(?:$|[.?!,;]|and\b))/i,
  /\bused (?:for|to treat)\b/i,
  /\bwhat (?:does|do|will) (?!(?:i|we|you|he|she|they)\b)[^.?!,;]{1,60} (?:(?<!\bto )do(?=\s*(?:$|[.?!,;]|and\b|for\b|to\b))|treat|cure|help)/i,
  /किस ?लिए|क्या काम|किस काम|किस बीमारी/u,
  /எதற்காக|என்ன செய்யும்|எதுக்கு|என்ன பயன்/u,
]);

const SIDE_EFFECTS: readonly RegExp[] = composed([
  /\bside[- ]?effects?\b/i, /दुष्प्रभाव|दुष्परिणाम|साइड इफ़?ेक्ट|பக்க ?விளைவு/u,
  word("পার্শ্ব|সাইড এফেক্ট|దుష్ప్రభావ|సైడ్ ఎఫెక్ట్|ಅಡ್ಡ ?ಪರಿಣಾಮ|આડ ?અસર|ਮਾੜੇ ਪ੍ਰਭਾਵ|ਸਾਈਡ ਇਫੈਕਟ|പാർശ്വഫല|ପାର୍ଶ୍ୱ"),
]);

const INFORMATION: readonly RegExp[] = [...PURPOSE, ...SIDE_EFFECTS, /\binteractions?\b/i];

const REASON: readonly RegExp[] = composed([
  /\bwhy (?:do|am|should|must|did|was|is|are)\b/i, word("क्यों|ஏன்"),
]);

/** "Why is it twice a day?" is about the schedule, which can be read out. */
const ABOUT_THE_SCHEDULE = /\b(?:once|twice|thrice|times?|days?|morning|noon|afternoon|evening|night|food|meals?)\b|बार|सुबह|रात|शाम|दोपहर|दिन|खाने|முறை|காலை|இரவ|மதிய|நாள்|நாட்|உணவு/iu;

const composedText = (question: string) => question.normalize("NFC");
const clausesOf = (question: string) => composedText(question).split(/[.?!।,;]/u).filter((clause) => clause.trim());

function isPermission(clause: string, patterns: readonly RegExp[]): boolean {
  if (!matches(clause, patterns)) return false;
  return MORE_OF_IT.test(clause) || ASKS_HOW_MUCH_IS_ALLOWED.test(clause) || !matches(clause, ASKS_WHICH);
}

/** "Can I stop?", "I missed a dose", "can Mom take less?" */
export const asksToChange = (question: string) => matches(composedText(question), CHANGE);

/** "May I take it?", but not "when may I take it?", which the paper answers. */
export const asksPermission = (question: string) =>
  clausesOf(question).some((clause) => isPermission(clause, [...PERMISSION_DEMO, ...PERMISSION_ELSEWHERE]));

/** "What is it for?", "does it have side effects?" */
export const asksForInformation = (question: string) =>
  matches(composedText(question), INFORMATION) ||
  clausesOf(question).some((clause) => matches(clause, REASON) && !ABOUT_THE_SCHEDULE.test(clause));

const TWO_QUESTIONS = new RegExp(`\\band\\b|${START}(?:और|மற்றும்)${END}`, "iu");

/** "What is it for, and may I take two?": the half that asks for leave is not information. */
export const asksPermissionToo = (question: string) =>
  clausesOf(question).flatMap((clause) => clause.split(TWO_QUESTIONS))
    .some((clause) => !asksForInformation(clause) && asksPermission(clause));

/** What to say of a medicine that was looked up: only what was asked for, when that is clear. */
export function topicsAsked(question: string): readonly Topic[] {
  const text = composedText(question);
  const [uses, sideEffects] = [matches(text, [...PURPOSE, ...REASON]), matches(text, SIDE_EFFECTS)];
  if (uses === sideEffects) return ["uses", "sideEffects"];
  return uses ? ["uses"] : ["sideEffects"];
}

/** Whether any of it asks when or how to take it. */
export const asksForSchedule = (question: string) => matches(composedText(question), WHEN_OR_HOW);

const DEMO: readonly Language[] = ["en-IN", "hi-IN", "ta-IN"];
const AMOUNT = /\b(?:half|both|all)\b|(?:आध|पूर|பாதி|அரை)/iu;
const WITH_SOMETHING = /\bwith(?! (?:food|meals?|breakfast|lunch|dinner)\b)\b|के साथ|ுடன்|உடன்/iu;

/**
 * "May I take two?" Also any such question in a language whose words for an amount
 * the app does not know. Give it the question without medicine names and strengths.
 */
export const asksAboutAmount = (question: string) =>
  MORE_OF_IT.test(question) || AMOUNT.test(question) ||
  clausesOf(question).some((clause) => isPermission(clause, PERMISSION_ELSEWHERE)) ||
  DEMO.some((language) => canonicalNumbersAndWords(question, language).length > 0);

/** "With milk", which the paper's times of day do not answer. "With food" they may. */
export const asksAboutSomethingElse = (question: string) => WITH_SOMETHING.test(composedText(question));

/** What no label is asked about: food, drink, other medicines, pregnancy, and whether it is safe. */
const BEYOND_THE_LOOKUP: readonly RegExp[] = composed([
  /\b(?:interact\w*|alcohol|beer|wine|drink\w*|milk|juice|tea|coffee|pregnan\w*|breast-? ?feed\w*|safe\w*|overdose)\b/i,
  word("शराब|दूध|चाय|कॉफ़?ी|गर्भ|प्रेग्नेंसी|स्तनपान|सुरक्षित"),
  word("மது(?!மே|ர)|பால|டீ|தேநீர்|காபி|கர்ப்ப|தாய்ப்பால்|பாதுகாப்ப"),
]);

/** Stands for the name of any medicine on the prescription. */
export const THE_MEDICINE = "§";
/** "Compare with my last prescription", which has its own answer beside this one. */
const WITH_AN_OLDER_ONE = composed([
  /\b(?:with|from|to|than) (?:(?:my|her|his|our|their|the|that|this|mom's|dad's|papa's|mother's|father's) )*(?:(?:last|previous|old|older|earlier|first|past) )+(?:prescriptions?|papers?|time|visit)\b/giu,
  /(?:पिछल|पुरान|पहल)[^\s]* (?:(?:बार|वाल[ीेा]) (?:की |के )?)*(?:पर्च|नुस्ख|प्रिस्क्रिप्शन)[^\s]* के साथ/gu,
  /(?:முந்தைய|பழைய|கடந்த) [^\s]*(?:சீட்|ஸ்கிரிப்)[^\s]*(?:ுடன்|உடன்)/gu,
]);
const WITH_THE_MEDICINE = new RegExp(`\\b(?:with|from|of) ${THE_MEDICINE}|${THE_MEDICINE} के साथ|${THE_MEDICINE} ?(?:ுடன்|உடன்)`, "giu");

/**
 * Whether what a medicine is used for would only look like an answer. Give it the
 * question with each medicine's name replaced by THE_MEDICINE.
 */
export function isBeyondTheLookup(question: string): boolean {
  const text = WITH_AN_OLDER_ONE.reduce((left, words) => left.replace(words, " "), composedText(question));
  // "Side effects with Metformin" is about one medicine; "Metformin with aspirin" is not.
  const isAboutOne = text.split(THE_MEDICINE).length <= 2;
  const rest = isAboutOne ? text.replace(WITH_THE_MEDICINE, " ") : text;
  return matches(rest, BEYOND_THE_LOOKUP) || asksAboutSomethingElse(rest);
}
