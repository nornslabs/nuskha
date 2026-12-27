// Questions the app answers itself, without the model. They are looked for in all
// three languages at once: a patient may type in English about a Tamil prescription.

/** Patterns written the same way as the question they are matched against. */
function composed(patterns: readonly RegExp[]): readonly RegExp[] {
  return patterns.map((pattern) => new RegExp(pattern.source.normalize("NFC"), pattern.flags));
}

// Not inside another word: "खाली" (empty) is not "खा ली" (ate).
const START = "(?<![\\p{L}\\p{M}])";
const END = "(?![\\p{L}\\p{M}])";

const EN_TOOK = "(?:took|taken|swallowed|ate|eaten|gave|given)";
const EN_NOT = "(?<!(?:\\bnot|n['’]t) )";
const EN_MISTAKE = "\\bby (?:mistake|accident)\\b";
// The words between "took" and "by mistake", short of a new question: "did I ...".
const EN_GAP = "(?:(?!\\b(?:did|was|is) (?:i|it|that|this)\\b)[^.?!]){0,40}";

// Took it, not "did not take" and not "forgot to take".
const HI_TOOK = `(?<!नहीं )${START}(?:(?:ले|खा|निगल) (?:ली|लीं|लिया|लिए|लिये)|(?:खा|निगल) (?:गया|गई|गए|गये)|ली|लीं|लिया|खाई|खायी|खाया|खाए|खाये|निगली|निगला)${END}`;
const HI_MORE = "(?:दोगुन[ाी]|दुगुन[ाी]|दुगन[ाी]|डबल|ज़्यादा|ज्यादा|अधिक) (?:खुराक|डोज़|डोज|गोली|गोलियां|गोलियाँ|मात्रा)";

const TA_TOOK = "(?:எடுத்துவிட்|எடுத்துட்|எடுத்தேன்|எடுத்தார்|சாப்பிட்டுவிட்|சாப்பிட்டுட்|சாப்பிட்டேன்|சாப்பிட்டார்|போட்டுவிட்|போட்டுட்|போட்டேன்|போட்டார்|விழுங்கிவிட்|விழுங்கிட்|விழுங்கினே|விழுங்கினா)";
const TA_MORE = "(?:இரட்டை|டபுள்|இரண்டு மடங்கு|அதிக)\\s*(?:அளவு|டோஸ்|மாத்திரை|மருந்து)";

// An allergy is urgent only as a reaction happening now. "I have an allergy", "can it
// cause an allergy?" and "allergy tablet" are not.
const HI_ALLERGY = "(?:ए|ऐ|अ)लर्जी";
const HI_ALLERGY_GAP = `(?:(?!नहीं|सकत|${START}है${END}|की (?:दवा|गोली|टैबलेट))[^।?.!]){0,40}`;
const HI_STARTED = `(?:हो (?:रही|रहा|गई|गयी|गया|चुकी)|हुई|हुआ|शुरू|बढ़ (?:रही|गई|गयी)|आ (?:रही|गई|गयी))${END}(?! (?:थी|था))`;
const HI_SYMPTOM = "(?:सांस|साँस|सूजन|सूज|दाने|चकत्ते|खुजली|चक्कर|उल्टी)";
const HI_SYMPTOM_NOW = `${HI_SYMPTOM}(?: (?:भी )?(?:है|हैं)${END}|[^।?.!]{0,30}${START}(?:रही|रहा|रहे|गई|गयी|गया|गए|आए|हुई|हुए|तकलीफ|दिक्कत|कठिनाई))`;

const TA_ALLERGY = "(?:ஒவ்வாமை|அலர்ஜி)";
const TA_ALLERGY_GAP = "(?:(?!வில்லை|உள்ளது|இருக்|உண்டு|மாத்திரை|மருந்து(?!க்|\\s*(?:சாப்பி|எடுத்)))[^.?!]){0,40}";
// Not "if it comes" (ஏற்பட்டால்), "never came" (ஏற்பட்டதில்லை) or "had come" (ஏற்பட்டிருந்தது).
const TA_STARTED = "(?:(?:ஏற்பட்ட|வந்த)(?!ா|தில்லை|ிருந்த)|ஏற்படுகிற|ஏற்படுது|வருகிற|வருது|(?:ஆ|யா)(?:கி|யி)(?:வி|டு|ரு)|தொடங்கி|ஆரம்பி|அதிகமாகி)";
const TA_SYMPTOM_NOW = "(?:மூச்சு|வீங்கு|வீங்கி|(?:வீக்க|அரிப்பு|தடிப்பு|சொறி|வாந்தி|மயக்க)[^.?!]{0,30}(?:ஏற்பட்ட|வந்த|வருகிற|வருது|இருக்|உள்ள))";

const ALLERGIC_REACTION: readonly RegExp[] = [
  new RegExp(`${HI_ALLERGY}${HI_ALLERGY_GAP}${START}${HI_STARTED}`, "u"),
  /(?:ए|ऐ|अ)लर्ज(?:ी|िक)[^।?.!]{0,15}(?:रिएक्शन|रिऐक्शन|प्रतिक्रिया)/u,
  // "Allergy after the tablet", "allergy now".
  new RegExp(`${START}(?:के बाद|लेते ही|खाते ही|अभी)(?: (?:मुझे|मुझको|बहुत|तेज़))* ${HI_ALLERGY}(?: है)?\\s*(?:$|[।?.!,])`, "u"),
  new RegExp(`${HI_ALLERGY}[^?]*${HI_SYMPTOM_NOW}`, "u"),
  new RegExp(`${HI_SYMPTOM_NOW}[^?]*${HI_ALLERGY}`, "u"),
  new RegExp(`${TA_ALLERGY}${TA_ALLERGY_GAP}${TA_STARTED}`, "u"),
  new RegExp(`${TA_ALLERGY}[^.?!]{0,15}(?:எதிர்வினை|ரியாக்ஷன்|ரியாக்சன்)`, "u"),
  new RegExp(`(?:பிறகு|பின்|பின்பு|பின்னர்|அப்புறம்|இப்போது|இப்போ|இப்ப)(?: (?:எனக்கு|கடுமையான))* ${TA_ALLERGY}(?: (?:உள்ளது|இருக்கிறது|இருக்கு))?\\s*(?:$|[.?!,])`, "u"),
  new RegExp(`${TA_ALLERGY}[^?]*${TA_SYMPTOM_NOW}`, "u"),
  new RegExp(`${TA_SYMPTOM_NOW}[^?]*${TA_ALLERGY}`, "u"),
];

const URGENT: readonly RegExp[] = composed([
  /\b(?:overdose|took too much|took extra|took too many|strong reaction|severe reaction|allergic reaction|trouble breathing|difficulty breathing)\b/i,
  new RegExp(`${EN_NOT}\\b(?:took|taken|swallowed|ate|eaten|had) (?:way |far )?too (?:many|much)\\b`, "i"),
  new RegExp(`${EN_NOT}\\b(?:took|taken|swallowed|had) (?:a |an |the )?(?:double|extra)(?: the)? (?:dose|tablets?|pills?|capsules?)\\b`, "i"),
  new RegExp(`${EN_NOT}\\b${EN_TOOK}\\b${EN_GAP}${EN_MISTAKE}`, "i"),
  new RegExp(`${EN_MISTAKE}[^.?!]{0,20}${EN_NOT}\\b${EN_TOOK}\\b`, "i"),
  /\b(?:accidentally|mistakenly) (?:took|taken|swallowed|ate|gave|given|had)\b/i,
  /ज़्यादा दवा/u, /अधिक दवा/u, /तेज़ प्रतिक्रिया/u, /सांस लेने में कठिनाई/u,
  new RegExp(`(?:गलती|ग़लती|भूल) से[^।?]*${HI_TOOK}`, "u"),
  new RegExp(`${HI_MORE}[^।?]*${HI_TOOK}`, "u"),
  /அதிகமாக மருந்து/u, /கடுமையான எதிர்வினை/u, /மூச்சுத் திணறல்/u,
  /(?:தவறுதலாக|தவறாக|தெரியாமல்)(?![^.?]*(?:மறந்|வில்லை))[^.?]*(?:எடுத்|சாப்பிட்|போட்|விழுங்)/u,
  new RegExp(`${TA_MORE}[^.?]*${TA_TOOK}`, "u"),
  ...ALLERGIC_REACTION,
]);

/** Whether to change how it is taken. Never answered, however it is asked. */
const CHANGE: readonly RegExp[] = composed([
  /\b(?:can|could|may|should|shall) i (?:stop|skip|increase|reduce|double)\b/i,
  /\bis it (?:ok|okay|safe|fine|alright|all right) (?:to|if i) (?:double|stop|skip|increase|reduce)\b/i,
  /बंद कर/u, /நிறுத்த/u,
]);

/** What a medicine is for or may do, which the paper does not say. */
const INFORMATION: readonly RegExp[] = composed([
  /\bwhat (?:is|are) .{1,60} for\b/i,
  /\b(?:side effects?|interactions?|what is .{1,60} used for)\b/i,
  /किस लिए/u, /किसलिए/u, /दुष्प्रभाव/u,
  /எதற்காக/u, /பக்கவிளைவு/u,
]);

/** The same asked in other words. V1 leaves these to its model. */
const INFORMATION_ASKED_LOOSELY: readonly RegExp[] = composed([
  /\bwhat (?:does|do|will) .{1,60} (?:do|treat|cure|help)\b/i,
  /\bwhy (?:do|am|should|must|did|was|is|are)\b/i,
  /\bused (?:for|to treat)\b/i,
  /क्या काम/u, /क्यों/u, /किस काम/u, /किस बीमारी/u, /साइड इफ़?ेक्ट/u,
  /என்ன செய்யும்/u, /(?<![\p{L}\p{M}])ஏன்/u, /எதுக்கு/u, /என்ன பயன்/u,
]);

/** "May I take it?": refused, unless it only asks when or how, which the paper says. */
const PERMISSION: readonly RegExp[] = composed([
  /\b(?:can|could|may|should|shall) i (?:take|have)\b/i,
  /\bis it (?:ok|okay|safe|fine|alright|all right) (?:to|if i) (?:take|have)\b/i,
  /क्या.*(?:ले सकता|ले सकती|लेनी चाहिए)/u,
  new RegExp(`(?:ले|खा)\\s*(?:सकता|सकती|सकते|सकूँ|सकूं|लूँ|लूं)${END}`, "u"),
  /(?:எடுத்துக்\s?கொள்ளலாமா|எடுத்துக்கலாமா|எடுக்கலாமா|சாப்பிடலாமா|போடலாமா|போட்டுக்கொள்ளலாமா|விழுங்கலாமா)/u,
  /(?:எடுத்துக்\s?கொள்ளட்டுமா|எடுத்துக்கட்டுமா|எடுக்கட்டுமா|சாப்பிடட்டுமா|சாப்பிட்டுக்கட்டுமா|போடட்டுமா|போட்டுக்கட்டுமா|விழுங்கட்டுமா)/u,
]);

const WHEN_OR_HOW: readonly RegExp[] = [
  /\b(?:when|how|what time|how often|how many times(?: a day)?) (?:can|could|may|should|shall) i\b/i,
  new RegExp(`${START}(?:कब|कैसे|किस समय|कितनी बार)${END}`, "u"),
  /எப்போது|எப்பொழுது|எப்படி/u,
];

/** Another dose, or more of one: never just a question of when. */
const MORE_OF_IT = /\b(?:extra|more|again|another|double|instead)\b|दोबारा|फिर से|दोगुन|डबल|ज़्यादा|மீண்டும்|இரட்டை/iu;

const matches = (text: string, patterns: readonly RegExp[]) => patterns.some((pattern) => pattern.test(text));

const asksWhenOrHow = (clause: string) => matches(clause, WHEN_OR_HOW) && !MORE_OF_IT.test(clause);

export function isUrgent(question: string): boolean {
  return matches(question.normalize("NFC"), URGENT);
}

/** "Can I stop?", "is it safe to double it?" */
export const asksToChange = (question: string) => matches(question.normalize("NFC"), CHANGE);

/** "What is it for?", "does it have side effects?" */
export const asksForInformation = (question: string) =>
  matches(question.normalize("NFC"), [...INFORMATION, ...INFORMATION_ASKED_LOOSELY]);

/** "May I take it?", but not "when may I take it?", which the paper answers. */
export function asksPermission(question: string): boolean {
  // Each clause by itself, so that one asking "when" cannot carry another through.
  return question
    .normalize("NFC")
    .split(/[.?!।,;]/)
    .some((clause) => matches(clause, PERMISSION) && !asksWhenOrHow(clause));
}

/** Whether any of it asks when or how to take it. */
export const asksForSchedule = (question: string) => matches(question.normalize("NFC"), WHEN_OR_HOW);

/** Another dose, or part of one. */
export const asksAboutAmount = (question: string) =>
  MORE_OF_IT.test(question) || /\b(?:half|both|all)\b|(?:आध|पूर|பாதி|அரை)/iu.test(question);

/** What V1 refuses without asking the model. */
export function asksForAdvice(question: string): boolean {
  return asksToChange(question) || matches(question.normalize("NFC"), INFORMATION) || asksPermission(question);
}
