// The safety check (A8). Every reply passes through it before anyone sees or hears it.
import { askCopy } from "@/lib/answer/copy";
import { hasUnsupportedNumber, questionMedicineIndexes, sourceLines, type AskSource } from "@/lib/answer/grounding";
import { asksAboutAmount, asksForInformation, asksForSchedule, asksPermission, asksToChange } from "@/lib/answer/patterns";
import { canonicalNumbersAndWords } from "@/lib/explain/compose";
import { fixedExplanation } from "@/lib/explain/fallback";
import { hasForeignScript, inScript } from "@/lib/explain/names";
import { foodTiming } from "@/lib/food-words";
import { canonicalInstruction } from "@/lib/normalise";
import { certainMedicine } from "@/lib/readable";
import type { AnswerKind, AnswerPart, Language, Medicine } from "@/lib/records";
import { withoutHowOften } from "./how-often";
import { checkSchedule, mentionsIn, scheduleOf, timesNamed, withoutNames } from "./schedule";
import type { AgentReply, ReplyPart } from "./tools";

export type CheckedAnswer = { kind: AnswerKind; text: string; sources: AskSource[]; parts: AnswerPart[] };
type Asked = { question: string; medicines: Medicine[]; language: Language };

/** More medicines than this are too many to read out before saying "ask your pharmacist". */
const MAX_REPEATED = 3;
/** The languages in which permission is recognised. */
const PERMISSION_LANGUAGES: readonly Language[] = ["en-IN", "hi-IN", "ta-IN"];

const fixed = (kind: AnswerKind, text: string): CheckedAnswer => ({ kind, text, sources: [], parts: [] });

/** Labelled parts, then the app's own sentence. What is shown, saved and spoken is this one text. */
function joined(kind: AnswerKind, labelled: AnswerPart[], ending: string | null): CheckedAnswer {
  if (!labelled.length) return fixed(kind, ending ?? "");
  const parts = ending ? [...labelled, { source: null, text: ending, sources: [] }] : labelled;
  const lines = new Map(labelled.flatMap(({ sources }) => sources).map((line) => [JSON.stringify(line), line]));
  return { kind, text: parts.map(({ text }) => text).join(" "), sources: [...lines.values()], parts };
}

/** The medicines a part rests on, or none if it cites one that is not there or was not asked about. */
function citedBy({ medicineIndexes }: ReplyPart, { question, medicines }: Asked): number[] {
  const indexes = [...new Set(medicineIndexes)].sort((a, b) => a - b);
  const named = questionMedicineIndexes(medicines, question);
  const strayed = indexes.some((index) => !medicines[index] || (named.length > 0 && !named.includes(index)));
  return strayed ? [] : indexes;
}

type Kept = AnswerPart & { saysWhen: boolean; cited: number[] };

/** The part as it may be shown, or null when the paper does not support it. */
function paperPart(part: ReplyPart, asked: Asked): Kept | null {
  const { question, medicines, language } = asked;
  const shown = part.text.trim();
  const cited = citedBy(part, asked);
  const sources = sourceLines(medicines, cited);
  if (!shown || !sources) return null;

  const text = canonicalInstruction(shown.normalize("NFC"));
  if (mentionsIn(text, medicines).some(({ indexes }) => !indexes.some((index) => cited.includes(index)))) return null;
  const schedule = checkSchedule(text, medicines, cited, language);
  if (!schedule.agrees) return null;

  // How often has just been checked against the paper. The numbers left are doses, strengths and days.
  const rest = withoutHowOften(text, schedule.stated);
  const named = questionMedicineIndexes(medicines, question);
  const invented = [...new Set([language, "en-IN" as const])]
    .some((spoken) => hasUnsupportedNumber(rest, medicines, cited, named, spoken));
  return invented ? null : { source: "prescription", text: shown, sources, saysWhen: schedule.says, cited };
}

/** What the paper says about some medicines, in fixed words, so that no yes or no of the model's is in it. */
function inFixedWords(indexes: number[], { medicines, language }: Asked): AnswerPart[] {
  if (!indexes.length || indexes.length > MAX_REPEATED) return [];
  const known = indexes.map((index) => {
    const medicine = certainMedicine(medicines[index]);
    const { timesADay } = scheduleOf(medicine, language);
    // "2-0-2" is 4 tablets but 2 times a day.
    return timesADay === null ? medicine : { ...medicine, timesPerDay: { value: timesADay, state: "ok" as const } };
  });
  const text = fixedExplanation(known, language).medicines.map(({ sentence }) => sentence).join(" ");
  return [{ source: "prescription", text, sources: sourceLines(medicines, indexes) ?? [] }];
}

/** The question without medicine names and strengths, whose numbers are not amounts asked about. */
function hasAmount({ question, medicines }: Asked): boolean {
  const rest = withoutNames(question, mentionsIn(question, medicines))
    .replace(/\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?)(?![a-z])/giu, " ");
  return asksAboutAmount(rest) || PERMISSION_LANGUAGES.some((language) => canonicalNumbersAndWords(rest, language).length > 0);
}

/**
 * Whether "may I take it in the morning?" is a yes on the paper itself: it asks about
 * a time of day or food, and that is what is written for each medicine.
 */
function paperPermits(asked: Asked, cited: number[]): boolean {
  const { question, medicines, language } = asked;
  const times = PERMISSION_LANGUAGES
    .map((spoken) => timesNamed(question, spoken))
    .reduce((all, some) => [all[0] || some[0], all[1] || some[1], all[2] || some[2]] as const);
  const food = foodTiming(question);
  if (!cited.length || (!times.some(Boolean) && !food)) return false;
  return cited.every((index) => {
    const schedule = scheduleOf(medicines[index], language);
    return times.every((time, at) => !time || schedule.timesOfDay[at]) && (!food || food === schedule.food);
  });
}

/** Names may be in any letters; the rest has to be in the language asked for. */
function isInLanguage(text: string, { medicines, language }: Asked): boolean {
  const words = withoutNames(text, mentionsIn(text, medicines));
  return !hasForeignScript(words, language) && (inScript(words, language) || !/\p{L}/u.test(words));
}

/**
 * What the patient is told, from a reply whose words are not trusted. A part the
 * paper does not support is removed. Advice, and what the app has no source for, get
 * the app's own sentences. Null when the reply is in another language.
 */
export function checkReply({ action, parts }: AgentReply, asked: Asked): CheckedAnswer | null {
  const { question, medicines, language } = asked;
  const copy = askCopy(language);
  if (action === "urgent") return fixed("urgent", copy.urgent);

  const fromPaper = parts.filter(({ source }) => source === "prescription");
  const cited = [...new Set(fromPaper.flatMap((part) => citedBy(part, asked)))].sort((a, b) => a - b);
  const permission = asksPermission(question);
  // No other source is trusted yet: no lookup or memory exists for a part to rest on.
  const unsourced = parts.length > fromPaper.length;
  const consult = () => {
    const named = questionMedicineIndexes(medicines, question);
    const only = medicines.length === 1 ? [0] : [];
    const asksHowMuch = permission && !cited.length ? (named.length ? named : only) : [];
    return joined("consult", inFixedWords(cited.length ? cited : asksHowMuch, asked), copy.consult);
  };

  if (asksToChange(question)) return consult();
  if (asksForInformation(question)) {
    return joined("no_info", asksForSchedule(question) ? inFixedWords(cited, asked) : [], copy.noInfo);
  }
  if (action === "consult") return consult();
  if (permission && hasAmount(asked)) return consult();
  if (action === "clarify") return fixed("clarify", copy.clarify);
  if (action === "off_topic") return fixed("off_topic", copy.offTopic);
  if (unsourced && !fromPaper.length) return fixed("no_info", copy.noInfo);
  if (permission && !paperPermits(asked, cited)) return consult();

  if (!fromPaper.every(({ text }) => isInLanguage(text, asked))) return null;
  const kept = fromPaper.flatMap((part) => paperPart(part, asked) ?? []);
  // "Yes, you can" is the model's word alone. The paper's answer names when.
  if (permission && !kept.some(({ saysWhen }) => saysWhen)) return consult();
  if (!kept.length) return unsourced ? fixed("no_info", copy.noInfo) : fixed("refusal", copy.refusal);
  const labelled = kept.map(({ source, text, sources }) => ({ source, text, sources }));
  return joined("answer", labelled, unsourced ? copy.noInfo : null);
}
