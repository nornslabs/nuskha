// What a label states: which listed conditions it says the medicine treats, and which
// listed side effects it says there are. A label also names conditions it does not
// treat, ones it only makes less likely, and ones its patients happen to have, so a
// name counts only straight after words such as "indicated for the treatment of".
// Whatever is not clearly stated is left out.
import { namesOnLabels, plainTerm, type Topic } from "./terms";

/** After it stands only what the medicine is not for. */
const LIMITATIONS = /\blimitations?\b/i;
/** "[see Clinical Studies (14)]" */
const REFERENCES = /\[[^\]]*\]/gu;
/** "(1.2)" ends an entry in a list, often in place of a full stop. */
const SECTION_NUMBERS = /\(\s*\d+(?:\.\d+)?(?:\s*,\s*\d+(?:\.\d+)?)*\s*\)(?!\s*:)/gu;
/** "1. Vaginal candidiasis" */
const LIST_NUMBERS = /(?<=[\s:])\d{1,2}\.\s+(?=[A-Z])/gu;
const ENTRY = "•";
const BULLETS = /[•·●◦○▪■]|\s[-–]\s/gu;
/** Ends a sentence, unless the full stop belongs to a short form such as "e.g." */
const SENTENCE_END = /(?<!\b(?:[Ee]\.g|[Ii]\.e|[Vv]s|[Ee]tc|[Aa]pprox|[Ii]ncl|[Cc]f|[Nn]o|[A-Za-z])\.)(?<=[.!?])\s+(?=[^a-z\s])/u;

/** Words that would read as something else below, with what they mean. "T2D" and fats are treated by lowering a number. */
const REWORDED: readonly (readonly [RegExp, string])[] = [
  [/\bwith (?:or|and) without\b/gi, "with or sans"],
  [/\bwithout (?:clinically evident|established) (?:CHD|coronary heart disease|cardiovascular disease)\b/gi, "at risk"],
  [/\b(?:prevention|prophylaxis) (?:and|or) (?:the )?(?:chronic |acute )?treatment of\b/gi, "treatment of"],
  [/\btreatment (?:and|or) (?:prevention|prophylaxis) of\b/gi, "treatment of"],
  [/\b(?:treatment|management) of (?:(?:adult|pediatric|and) )*(?:adults|patients|children) with (?:signs and symptoms of )?/gi, "treatment of "],
  [/,? (?:alone or with other antihypertensive agents,? )?to lower blood pressure\b/gi, ","],
  [/\btreatment of the following\b/gi, "treatment of"],
  [/\breduces fever\b/gi, "relieves fever"],
  [/\bsymptoms (?:due to|associated with)\b/gi, "symptoms of"],
  [/\b(?:with|of|in) the following (?:infections|conditions)\b/gi, "for the treatment of"],
  [/\b(?:reduce|lower|reduc(?:tion|tions) (?:of|in)) (?:elevated )?(?:total cholesterol|total-c|low-density lipoprotein|ldl)[^.:•]{0,120}?(?= in\b|[:•.])/gi, "improve lipid control"],
];

const DENIED =
  /\b(?:not?|nor|never|neither|none|cannot|without|except|excluding|unless|unable|unlikely|unlike|fail(?:s|ed|ing)?|ineffective|insufficient|lack\w*|little|contraindicat\w*|avoid\w*|unapproved|unproven|unsupported|unsafe|off-label|investigat\w*|stud(?:y|ies|ied)|trials?|whether|instead|hardly|seldom|rarely|scarcely|barely|poor(?:ly)?|inferior|unknown|uncertain|unclear|doubtful|questionable|prohibited|forbidden|banned|refus\w*|withh[eo]ld\w*|refrain\w*|formerly|previously|historically|used to be|may be indicated|which (?:is|are) indicated|only the|ruled out|(?:rather|other) than|stop\w*|discontinu\w*|withdr[ae]w\w*|overdos\w*)\b|n['’]t\b/i;
/** A denial that goes on into the sentences after it. */
const DENIES_A_LIST = /:|\b(?:following|below|some|these|those|certain|uses|conditions|indications)\b/i;
const SAYS_IT_IS_FOR = /\b(?:is|are|be) (?:also )?(?:indicated|useful|effective)\b/i;

/** What each kind of word does to the conditions that come after it. */
const MARKS = [
  // It treats them.
  ["treats", /\b(?:indicated|treat|treats|treatment|relief|relieves?|management)\b/],
  // It lowers their risk, or has something else to do with them, to the end of the entry.
  ["risk", /\b(?:prevent\w*|prophyla\w*|reduc\w*|lower\w*|decreas\w*|delay\w*|slow\w*|risks?|rates?|incidence|chances?|likelihood|protect\w*|history|recurrences?|worsen\w*|exacerbat\w*|aggravat\w*|caus(?:es?|ing)|induc\w*|increas\w*|complicat\w*|diagnos\w*|detect\w*)\b/],
  // The people or the illness it is about have them.
  ["others", /\b(?:with(?! or sans)|who|whose|having|due to|caused by|secondary to|result(?:s|ing) (?:from|in)|because of|following|after|during|despite|receiving|undergoing)\b/],
  // "To improve glycemic control in adults with" is how a label says that it treats these two.
  ["glycemic", /\bglycemic control\b/],
  ["lipid", /\blipid control\b/],
] as const;
type Mark = (typeof MARKS)[number][0];
const MARK = new RegExp(MARKS.map(([name, words]) => `(?<${name}>${words.source})`).join("|"), "giu");
const MEASURED: Partial<Record<Mark, RegExp>> = {
  glycemic: /^type 2 diabetes$/, lipid: /^(?:high cholesterol|high levels of fats in the blood|high triglycerides)$/,
};

/** Beside any other word the name is part of a longer one: "pulmonary arterial hypertension", "asthma clinic". */
const BEFORE = /(?:^|[,;:•()/]|\b(?:of|for|with|the|an?|and|or|in|to|treats?|treating|relieves?|relief|management|acute|chronic|mild|moderate|symptomatic|active|primary|secondary|essential|uncomplicated|minor|initial|recurrent|intestinal|acquired|frequent|adults?))\s*$/iu;
const AFTER = /^\s*(?:$|[.,;:•()/]|(?:and|or|in|to|when|as|alone|either|for|by|due|associated|caused|with|that|which|is|are|usually|severe|temporarily)\b)/iu;

type Found = { plain: string; start: number; end: number };

const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&").replace(/ /gu, "\\s+");
const anyOf = (topic: Topic) => new RegExp(`(?<![\\p{L}\\p{N}-])(?:${namesOnLabels(topic).map(escaped).join("|")})(?![\\p{L}\\p{N}-])`, "giu");
const NAMES: Readonly<Record<Topic, RegExp>> = { uses: anyOf("uses"), sideEffects: anyOf("sideEffects") };

function namesIn(text: string, topic: Topic): Found[] {
  return [...text.matchAll(NAMES[topic])].flatMap((match) => {
    const plain = plainTerm(topic, match[0]);
    return plain ? [{ plain, start: match.index, end: match.index + match[0].length }] : [];
  });
}

export const sentencesOf = (text: string): string[] => text.split(SENTENCE_END);

/** Some labels leave out the points of a list: "rheumatoid arthritis osteoarthritis". */
const standsAlone = (text: string, { start, end }: Found, others: Found[]) =>
  (BEFORE.test(text.slice(0, start)) || others.some((other) => /^\s+$/u.test(text.slice(other.end, start)))) &&
  (AFTER.test(text.slice(end)) || others.some((other) => /^\s+$/u.test(text.slice(end, other.start))));

/** "Migraine prophylaxis" */
const IS_FOR_PREVENTION = /^(?:\s+[\w-]+){0,2}\s+(?:prevention|prophylaxis|prophylactic|risk|reduction)\b/iu;

/** What the words before it make of a condition: the last of them counts, but a risk holds until the next entry. */
function isTreated(before: string, plain: string): boolean {
  let state: Mark | null = null;
  for (const entry of before.split(ENTRY)) {
    let isRisk = false;
    for (const { groups } of entry.matchAll(MARK)) {
      const mark = MARKS.find(([name]) => groups?.[name])![0];
      if (mark in MEASURED) isRisk = false;
      const isMeasured = state !== null && state in MEASURED && mark === "others";
      if (isRisk || isMeasured) continue;
      isRisk = mark === "risk";
      state = mark;
    }
  }
  return state === "treats" || Boolean(state && MEASURED[state]?.test(plain));
}

function usesInSentence(sentence: string): string[] {
  const found = namesIn(sentence, "uses");
  return found.filter((one) => standsAlone(sentence, one, found) && !IS_FOR_PREVENTION.test(sentence.slice(one.end)) &&
    isTreated(sentence.slice(0, one.start), one.plain)).map(({ plain }) => plain);
}

const readable = (label: string): string => REWORDED.reduce((left, [words, meaning]) => left.replace(words, meaning),
  label.split(LIMITATIONS)[0].replace(REFERENCES, " ").replace(LIST_NUMBERS, ` ${ENTRY} `)
    .replace(SECTION_NUMBERS, `. ${ENTRY} `).replace(BULLETS, ` ${ENTRY} `).replace(/\s+/gu, " "));

/** What the label says the medicine treats, in plain names and in its order. */
export function usesStated(label: string): string[] {
  const text = readable(label);
  let uses: string[] = [];
  let wasDenied = false;
  for (const sentence of sentencesOf(text)) {
    if (DENIED.test(sentence)) {
      if (DENIES_A_LIST.test(sentence)) break;
      wasDenied = true;
    } else if (!wasDenied || SAYS_IT_IS_FOR.test(sentence)) {
      uses = [...uses, ...usesInSentence(sentence)];
    }
  }
  return [...new Set(uses)];
}

/** The conditions it speaks of at all, without denying that they are treated. */
export const usesNamed = (label: string): string[] =>
  sentencesOf(readable(label)).filter((sentence) => !DENIED.test(sentence)).flatMap((sentence) => namesIn(sentence, "uses").map(({ plain }) => plain));

const NOT_AN_EFFECT =
  /\b(?:reliev\w*|relief|prevent\w*|improv\w*|indicated|treat(?:s|ment (?:of|for))?|used (?:to|for)|(?:less|lower|fewer|similar|equal|comparable)\b.*\bplacebo|placebo\b.*\b(?:more|higher|greater))\b/i;

/** The side effects the label says there are, in plain names and in its order. */
export function sideEffectsStated(label: string): string[] {
  const sentences = sentencesOf(label.replace(/\s+/gu, " ")).filter((sentence) => !DENIED.test(sentence) && !NOT_AN_EFFECT.test(sentence));
  return [...new Set(sentences.flatMap((sentence) => namesIn(sentence, "sideEffects").map(({ plain }) => plain)))];
}
