// The safety check (A8). The model chooses what to do and which medicines it is about.
// None of its words are passed on: the app writes them from the record.
import { askCopy } from "@/lib/answer/copy";
import { hasUnsupportedNumber, questionMedicineIndexes, withoutMedicineNames } from "@/lib/answer/grounding";
import { foodTiming } from "@/lib/food-words";
import { lookupCopy } from "@/lib/medicine-info/copy";
import { holdsDose } from "@/lib/medicine-info/phrases";
import { canonicalInstruction } from "@/lib/normalise";
import type { AnswerKind, AnswerPart, Language, Medicine, PaperLine } from "@/lib/records";
import type { LookedUp } from "./lookup";
import { paperParts, sayMedicines, scheduleOf, timesNamed } from "./paper";
import { formatComparison, type HistoryState } from "./history";
import {
  asksAboutAmount, asksAboutSomethingElse, asksForInformation, asksForSchedule, asksPermission, asksPermissionToo, asksToChange, isBeyondTheLookup, THE_MEDICINE,
} from "./questions";
import type { AgentReply, ReplyPart } from "./tools";

export type CheckedAnswer = { kind: AnswerKind; text: string; sources: PaperLine[]; parts: AnswerPart[] };
type Asked = {
  question: string;
  medicines: Medicine[];
  language: Language;
  /** The medicines looked up this turn. */
  lookedUp: readonly LookedUp[];
};

/** More medicines than this are too many to read out before saying "ask your pharmacist". */
const MAX_REPEATED = 3;
const STRENGTH = /\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?)(?![a-z])/giu;

const fixed = (kind: AnswerKind, text: string): CheckedAnswer => ({ kind, text, sources: [], parts: [] });

/** What the paper says, then the app's own sentence. What is shown, saved and spoken is this one text. */
function joined(kind: AnswerKind, labelled: AnswerPart[], ending: string | null): CheckedAnswer {
  if (!labelled.length) return fixed(kind, ending ?? "");
  const parts = ending ? [...labelled, { source: null, text: ending, sources: [] }] : labelled;
  return { kind, text: parts.map(({ text }) => text).join(" "), sources: labelled.flatMap(({ sources }) => sources), parts };
}

/**
 * The medicines a part is about. None, so that the part is removed, if one does not
 * exist, if all are other than those asked about, or if its text has a number that
 * is not on their lines (R12.20).
 */
function supportedBy({ medicineIndexes, text }: ReplyPart, { question, medicines, language }: Asked): number[] {
  const cited = [...new Set(medicineIndexes)];
  if (!cited.length || cited.some((index) => !medicines[index])) return [];
  const named = questionMedicineIndexes(medicines, question);
  if (named.length && !cited.some((index) => named.includes(index))) return [];

  // How many medicines it is about, and "2 times" for half a tablet twice, are not on a line as such.
  const count = cited.length > 1 ? cited.length : "";
  const known = `${count} ${sayMedicines(cited.map((index) => medicines[index]), language)}`;
  const written = canonicalInstruction(text.normalize("NFC"));
  const isInvented = [...new Set([language, "en-IN" as const])]
    .some((spoken) => hasUnsupportedNumber(written, medicines, cited, named, spoken, known));
  return isInvented ? [] : cited;
}

/** Whether "may I take it in the morning?" is a yes on the paper itself, for each medicine. */
function paperPermits({ question, medicines }: Asked, cited: number[]): boolean {
  const times = timesNamed(question);
  const food = foodTiming(question);
  if (!cited.length || (!times.some(Boolean) && !food) || asksAboutSomethingElse(question)) return false;
  return cited.every((index) => {
    const schedule = scheduleOf(medicines[index]);
    return times.every((time, at) => !time || Boolean(schedule.amounts?.[at])) && (!food || food === schedule.food);
  });
}

/** What the paper says about the medicines, and first how many there are when it is all of them. */
function answered({ medicines, language }: Asked, cited: number[]): AnswerPart[] {
  const isAll = medicines.length > 1 && cited.length === medicines.length;
  const count = isAll ? `${askCopy(language).count(medicines.length)} ` : "";
  return paperParts(medicines, cited, language).map((part) => ({ ...part, text: `${count}${part.text}` }));
}

type General = { kind: AnswerKind; parts: AnswerPart[]; ending: string };

/** Which looked-up medicines the reply is about: those it cites, or all when it cites none. A part that holds a dose is removed. */
function citedLookups(written: ReplyPart[], { lookedUp }: Asked, isAboutAll: boolean): readonly LookedUp[] {
  if (!written.length) return isAboutAll ? lookedUp : [];
  const sound = written.filter(({ text }) => !holdsDose(text));
  if (sound.some(({ medicineIndexes }) => !medicineIndexes.length)) return lookedUp;
  const cited = sound.flatMap(({ medicineIndexes }) => medicineIndexes);
  return lookedUp.filter(({ index }) => cited.includes(index));
}

/**
 * General information, only from what was looked up this turn, and the app's sentence
 * that has to follow it. The model's own words for it are never used (R12.20, R12.22).
 */
function generalInformation(parts: ReplyPart[], asked: Asked, isAskedFor: boolean): General {
  const { question, medicines, language } = asked;
  const copy = { ...askCopy(language), ...lookupCopy(language) };
  const none: General = { kind: "no_info", parts: [], ending: copy.noInfo };
  if (isBeyondTheLookup(withoutMedicineNames(medicines, question, THE_MEDICINE))) return none;

  const named = questionMedicineIndexes(medicines, question);
  const about = citedLookups(parts.filter(({ source }) => source === "general"), asked, isAskedFor)
    .filter(({ index }) => !named.length || named.includes(index));
  const found = about.flatMap((one) =>
    one.status === "found" && !holdsDose(one.text.replace(one.name, " ")) ? [one] : []);
  if (!found.length) {
    return about.some(({ status }) => status === "unavailable") ? { kind: "unavailable", parts: [], ending: copy.unavailable } : none;
  }

  // Said by name, since "this medicine" would seem to be the one that was found.
  const others = [...new Set([...named, ...about.map(({ index }) => index)])]
    .filter((index) => !found.some((one) => one.index === index));
  const isUnavailable = (index: number) => about.some((one) => one.index === index && one.status === "unavailable");
  const missing = others.map((index) =>
    isUnavailable(index) ? copy.unavailable : copy.noInfoAbout(medicines[index].name.value ?? ""));
  return {
    kind: "answer",
    parts: found.map(({ text }) => ({ source: "general", text, sources: [] })),
    ending: [copy.disclaimer, ...new Set(missing)].join(" "),
  };
}

/** What the patient is told, from a reply whose words are never used. */
export function checkReply({ action, parts }: AgentReply, asked: Asked, history?: HistoryState): CheckedAnswer {
  const { question, medicines, language } = asked;
  const copy = askCopy(language);
  if (action === "urgent") return fixed("urgent", copy.urgent);
  if (history?.needsPerson) return fixed("clarify", copy.askPerson);

  const fromPaper = parts.filter(({ source }) => source === "prescription");
  const cited = [...new Set(fromPaper.flatMap((part) => supportedBy(part, asked)))].sort((a, b) => a - b);
  // General information rests on a lookup made this turn, and memory on an older prescription found this turn.
  const general = generalInformation(parts, asked, asksForInformation(question));
  const hasHistoryResult = Boolean(history?.comparison || history?.noneFound);
  const memoryParts: AnswerPart[] = history?.comparison
    ? [{ source: "memory", text: formatComparison(history.comparison, language), sources: [] }]
    : history?.noneFound
      ? [{ source: "memory", text: copy.noOlderPrescription(history.person), sources: [] }]
      : [];
  const isUnsourced = parts.some(({ source }) => source === "general" || (source === "memory" && !hasHistoryResult));
  const repeated = (indexes: number[]) => indexes.length > MAX_REPEATED ? [] : paperParts(medicines, indexes, language);

  if (asksToChange(question)) return joined("consult", repeated(cited), copy.consult);
  if (asksForInformation(question)) {
    const known = [...(asksForSchedule(question) ? repeated(cited) : []), ...memoryParts, ...general.parts];
    return asksPermissionToo(question) && general.parts.length
      ? joined("consult", known, `${general.ending} ${copy.consult}`)
      : joined(general.kind, known, general.ending);
  }
  const isPermission = asksPermission(question);
  const consult = () => {
    const named = questionMedicineIndexes(medicines, question);
    const only = medicines.length === 1 ? [0] : [];
    const askedAbout = isPermission ? (named.length ? named : only) : [];
    return joined("consult", repeated(cited.length ? cited : askedAbout), copy.consult);
  };
  const isForAnAmount = isPermission && asksAboutAmount(withoutMedicineNames(medicines, question).replace(STRENGTH, " "));
  if (action === "consult" || isForAnAmount) return consult();
  if (action === "clarify") return fixed("clarify", copy.clarify);
  if (action === "off_topic") return fixed("off_topic", copy.offTopic);
  if (isUnsourced && !fromPaper.length && !memoryParts.length) return joined(general.kind, general.parts, general.ending);
  if (isPermission && !paperPermits(asked, cited)) return consult();
  const sourced = [...(cited.length ? answered(asked, cited) : []), ...memoryParts];
  if (!sourced.length) return isUnsourced ? joined(general.kind, general.parts, general.ending) : fixed("refusal", copy.refusal);
  return joined("answer", [...sourced, ...general.parts], isUnsourced ? general.ending : null);
}
