// Which medicines a question names, and whether one of them is not on the prescription.
// The model picks what to look up, and may pick the only one there is for a question
// about another, so the answer is held back unless the question fits (R12.20).
import { composed, matches } from "@/lib/answer/patterns";
import { KNOWN_MEDICINES } from "@/lib/medicine-info/known-medicines";
import { baseOf, ingredientsIn, withoutStrength } from "@/lib/medicine-info/names";
import type { Medicine } from "@/lib/records";

export type MedicinesAsked = {
  /** Those on the prescription that it names. */
  named: number[];
  /** Medicines it names that are not on the prescription, as they may be said. */
  others: string[];
  /** It names none on the prescription, and holds a word that may be the name of another. */
  mayBeAnother: boolean;
};

/** Stands in the question for a medicine on the prescription. */
const ON_PAPER = "§";

const INDIC = /[\u0900-\u0dff]/u;

/**
 * How a name sounds, roughly, so that "मेटफॉर्मिन" is found to be Metformin. Letters that
 * Indian scripts do not tell apart, or that are spelled either way, are one.
 */
const LATIN_SOUNDS: readonly (readonly [RegExp, string])[] = [
  [/x/g, "ks"], [/ph/g, "p"], [/th/g, "t"], [/sh|ch/g, "s"], [/c(?=[eiy])/g, "s"], [/[cqkg]h?/g, "k"], [/[bfvw]h?/g, "p"],
  [/dh?/g, "t"], [/[zj]/g, "s"], [/[^a-z]|[aeiouyh]/g, ""], [/m(?=[pt])/g, "n"], [/(.)\1+/g, "$1"],
];
const latinSound = (name: string) => LATIN_SOUNDS.reduce((left, [letters, sound]) => left.replace(letters, sound), name.toLowerCase());

/** Consonants stand at the same place in the block of each Indian script (Unicode). */
const INDIC_SOUNDS: readonly (readonly [number, number, string])[] = [
  [0x15, 0x18, "k"], [0x19, 0x19, "n"], [0x1a, 0x1d, "s"], [0x1e, 0x1e, "n"], [0x1f, 0x22, "t"], [0x23, 0x23, "n"],
  [0x24, 0x27, "t"], [0x28, 0x29, "n"], [0x2a, 0x2d, "p"], [0x2e, 0x2e, "m"], [0x30, 0x31, "r"], [0x32, 0x34, "l"],
  [0x35, 0x35, "p"], [0x36, 0x38, "s"], [0x01, 0x02, "n"], [0x58, 0x5a, "k"], [0x5b, 0x5b, "s"], [0x5c, 0x5d, "r"], [0x5e, 0x5e, "p"],
];
const BLOCK_SIZE = 0x80;
function indicSound(word: string): string {
  const sounds = [...word.normalize("NFC")].map((letter) => {
    const place = letter.codePointAt(0)! % BLOCK_SIZE;
    return INDIC_SOUNDS.find(([first, last]) => place >= first && place <= last)?.[2] ?? "";
  });
  return sounds.join("").replace(/m(?=[pt])/g, "n").replace(/(.)\1+/g, "$1");
}

/** Shorter ones are too like other words. */
const LEAST_SOUNDS = 3;
const LEAST_SOUNDS_OF_KNOWN = 5;
const KNOWN_SOUNDS: ReadonlyMap<string, string> = new Map(
  KNOWN_MEDICINES.map((name) => [latinSound(name), name] as const).filter(([sound]) => sound.length >= LEAST_SOUNDS_OF_KNOWN));
const KNOWN: ReadonlySet<string> = new Set(KNOWN_MEDICINES);

const said = (name: string) => name[0].toUpperCase() + name.slice(1);
const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&").replace(/\s+/gu, "\\s+");
const wordsOf = (text: string) => text.match(/[\p{L}\p{M}\p{N}\u200c\u200d§]+/gu) ?? [];

/** What the paper calls it: the names as written, and those alone, without a strength. */
const namesOf = ({ name, genericName }: Medicine): string[] =>
  [name.value, genericName.value].flatMap((value) => (value?.trim() ? [value.trim(), withoutStrength(value)] : []))
    .map((written) => written.toLowerCase()).filter((written) => written.length > 1);

const singleIngredient = (name: string): string | null => {
  const ingredients = ingredientsIn(name);
  return ingredients?.length === 1 ? baseOf(ingredients[0]) : null;
};

/** Makes another product of the name it follows: "Telma AM", "Metformin XR", "Pan D". So does any other short word that means nothing. */
const VARIANT = /^(?:am|d|plus|clav|forte|duo|trio|beta|gold|combi|active|cold)$/u;
const SHORT = /^[a-z]{1,3}$/u;
const isVariant = (word: string) => VARIANT.test(word) || (SHORT.test(word) && !ENGLISH.has(word));

type Heard = { word: string; indexes: number[] };

/** The question with every name from the paper marked, the longest first, so that a combination is not taken for its part. */
function markNames(question: string, medicines: Medicine[]): { text: string; named: Set<number> } {
  const names = [...new Set(medicines.flatMap(namesOf))].sort((a, b) => b.length - a.length);
  const holders = (name: string) => medicines.flatMap((medicine, index) => (namesOf(medicine).includes(name) ? [index] : []));
  const isWhole = (name: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{M}\\p{N}])`, "giu");
  return names.reduce(({ text, named }, name) => {
    const left = text.replace(isWhole(name), ` ${ON_PAPER} `);
    return { text: left, named: left === text ? named : new Set([...named, ...holders(name)]) };
  }, { text: question, named: new Set<number>() });
}

/** A word that is a name on the paper in another spelling or script. */
function heardAs(word: string, medicines: Medicine[]): Heard {
  const ingredient = INDIC.test(word) ? null : singleIngredient(word);
  const sound = INDIC.test(word) ? indicSound(word) : null;
  const indexes = medicines.flatMap((medicine, index) => {
    const isIt = namesOf(medicine).some((name) =>
      ingredient ? singleIngredient(name) === ingredient : sound !== null && sound.length >= LEAST_SOUNDS && latinSound(name) === sound);
    return isIt ? [index] : [];
  });
  return { word, indexes };
}

/** Every ingredient of a combination on the paper, in any order. */
function combinationAsked(words: readonly string[], medicines: Medicine[]): { indexes: number[]; parts: Set<string> } {
  const matching = medicines.flatMap((medicine, index) => {
    const parts = namesOf(medicine).map(ingredientsIn).filter((one) => one !== null && one.length > 1)
      .map((ingredients) => ingredients!.map(baseOf)).find((bases) => bases.every((base) => words.some((word) => singleIngredient(word) === base)));
    return parts ? [{ index, parts }] : [];
  });
  return { indexes: matching.map(({ index }) => index), parts: new Set(matching.flatMap(({ parts }) => parts)) };
}

/** The words of a question that points at a medicine and does not name it: "what does the second one do?" */
const ENGLISH = new Set(`
  a about ache aches after again all also an and any are as at be been because before big bitter blue body both brown but by can
  capsule capsules cause causes condition could cure daily day days did disease do doctor does doing don dose each effect
  effects eighth evening every exactly explain family father feel fifth first food for four fourth from gave get give given gives good
  green had harm has have having he help helps her hers here hi hello him his how i if illness in inside instead into is it its just kind
  know last like list long made main many may mean meant me medication medications medicine medicines mom more morning mother
  much mum my need new next night ninth no noon not now of ok okay on one ones only or orange other our out paper part pill pills pink
  please possible prescribed prescribes prescription problem problems purpose reason red say says second serious seventh she should side sir sixth small so
  some someone something syrup tablet tablets take taken taking takes tell ten tenth than thank thanks that the their them then there these they
  thing things third this those three time times to today treat treats treated treating twice two under understand up us use used uses using want was we were
  what whats when which while white who why will with work works would written yellow yes you your yours s t re m d ll ve
  wife husband son daughter grandmother grandfather dad papa mummy compare comparison compared previous older old earlier same different difference
  common commonly usually generally normally normal bad danger dangerous worried worry question see want wanted helpful tab tabs
  yeh ye ya yah is iska iske iski dawa dawai dawaai goli kis liye kisliye kya hai hain ka ke ki ko se kaam karti karta karte aur
  kyun kyu kaise mera mere meri mujhe batao bataiye doosri dusri pehli teesri wali hota hoti nuksan
`.trim().split(/\s+/u));

/** Beginnings of words, since endings vary. NOT CHECKED by a native speaker. */
const HINDI: readonly RegExp[] = composed([
  /^(?:यह|ये|यही|इस|इन|उस|उन|वह|वो|वे|जो|जिस|क्या|क्यों|क्यूँ|कैस|कौन|किस|किन|कब|कहाँ|कितन|लिए|लिये|काम|कर|है|हैं|हो|थ[ाीे]|का|के|की|को|से|में|मे|पर|और|या|भी|ही|तो|न|ना|नहीं|मत|सब|सभी|दोनों|सारी|सारे|हर|एक|दो|तीन|चार|पाँच|पांच)$/u,
  /^(?:दवा|गोल[ीि]|टैबलेट|टेबलेट|कैप्सूल|सिरप|औषध|नाम|बीमारी|रोग|दुष्प्रभाव|दुष्परिणाम|साइड|इफ़?ेक्ट|नुकसान|फायद|फ़ायद|असर|प्रभाव|इस्तेमाल|उपयोग|प्रयोग|होत|होन|हुआ|हुई|करत|करन|किय|दी|दिय|देत|लेन|लेत|लिख|बता|कृपया|ग(?:ई|य)|आत|मुझ|मेर|मैं|हम|आप|उनक|इनक|इसक|उसक|पहल|दूसर|तीसर|चौथ|पाँचव|आखिर|आख़िर|अगल|पिछल|वाल|सुबह|शाम|रात|दोपहर|दिन|खान|खाल|सफेद|सफ़ेद|लाल|पील|नील|गुलाबी|हर[ाीे]|छोट|बड़|डॉक्टर|डाक्टर|पर्च|नुस्ख|माँ|मां|पिता|मम्मी|पापा|सामान्य|आम|संभावित|सकत|चाहि|जान|मतलब|ठीक|इलाज|ज़?रूर)/u,
]);
const TAMIL: readonly RegExp[] = composed([
  /^(?:இது|இத|இந்|இவ|அது|அத|அந்|அவ|என்ன|எது|எத|எந்|எப்|எவ்|ஏன்|எனக்|என்|நான்|மருந்த|மாத்திர|காப்ஸ்யூல்|சிரப்|டானிக்|பக்க|விளைவு|நோய்|பிரச்சின|பயன்|பயன|உதவ|செய்|வேல|முதல்|முதலாவ|இரண்ட|மூன்ற|நான்க|கடைசி|அடுத்த|எல்லா|அனைத்|ஒரு|ஒன்ற|மற்ற|மற்றும்|காலை|மாலை|இரவ|மதிய|மருத்துவ|டாக்டர்|கொடுத்|எழுதி|தருக|சொல்|கூற|தயவு|வெள்ளை|சிவப்பு|மஞ்சள்|நீல|பச்சை|சிறிய|பெரிய|அம்மா|அப்பா|உள்ள|இருக்|ஏற்பட|வரும|வருமா|ஆகும்|உண்டா|உண்ட|குணப்|சிகிச்சை|பொதுவா|சாத்திய|தான்|கூட|பற்றி|நாள்|சாப்பிட|எடுத்)/u,
]);
const SCRIPT_WORDS: readonly (readonly [RegExp, (word: string) => boolean])[] = [
  [/\p{Script=Latin}/u, (word) => ENGLISH.has(word)],
  [/\p{Script=Devanagari}/u, (word) => matches(word, HINDI)],
  [/\p{Script=Tamil}/u, (word) => matches(word, TAMIL)],
];

const wordsOfScript = (word: string) => SCRIPT_WORDS.find(([script]) => script.test(word))?.[1];
/** "Prescription" in Malayalam, which sounds much like Carvedilol. */
const SOUNDS_LIKE_A_MEDICINE = /^കുറിപ്പടി/u;
/** An ordinary word of a question: "इस्तेमाल" sounds much like Stamlo. */
const isPlainWord = (word: string): boolean => SOUNDS_LIKE_A_MEDICINE.test(word) || (wordsOfScript(word)?.(word) ?? false);
/** In the scripts the app has no such words for, only medicines it knows are noticed. */
const mayBeAName = (word: string): boolean => /\p{L}/u.test(word) && wordsOfScript(word) !== undefined && !isPlainWord(word);

/** A medicine that is not on the paper, if this word is one the app knows. */
function knownOther(word: string): string | null {
  if (KNOWN.has(word)) return said(word);
  const sound = INDIC.test(word) && !isPlainWord(word) ? KNOWN_SOUNDS.get(indicSound(word)) : undefined;
  return sound ? said(sound) : null;
}

export function medicinesAsked(question: string, medicines: Medicine[]): MedicinesAsked {
  const marked = markNames(question.normalize("NFC").toLowerCase(), medicines);
  const words = wordsOf(marked.text);
  const combination = combinationAsked(words, medicines);
  const rest = words.filter((word) => word !== ON_PAPER && !combination.parts.has(singleIngredient(word) ?? ""))
    .map((word) => heardAs(word, medicines));
  const named = [...new Set([...marked.named, ...combination.indexes, ...rest.flatMap(({ indexes }) => indexes)])].sort((a, b) => a - b);
  const strangers = rest.filter(({ indexes }) => !indexes.length).map(({ word }) => word);
  const variants = words.filter((word, at) => words[at - 1] === ON_PAPER && isVariant(word));
  const isAllVariants = variants.length > 0 && variants.length === words.filter((word) => word === ON_PAPER).length;
  return {
    named: isAllVariants ? [] : named,
    others: [...new Set(strangers.map(knownOther).filter((name) => name !== null))],
    mayBeAnother: isAllVariants || (!named.length && strangers.some(mayBeAName)),
  };
}
