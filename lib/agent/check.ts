// The safety check (A8). The model chooses what to do and which medicines it is about.
// None of its words are passed on: the app writes them from the record.
import { askCopy } from "@/lib/answer/copy";
import { hasUnsupportedNumber, questionMedicineIndexes, withoutMedicineNames } from "@/lib/answer/grounding";
import { foodTiming } from "@/lib/food-words";
import { canonicalInstruction } from "@/lib/normalise";
import type { AnswerKind, AnswerPart, Language, Medicine, OfferedAction, PaperLine } from "@/lib/records";
import type { ActionState } from "./actions";
import { generalInformation } from "./general";
import type { LookedUp } from "./lookup";
import { paperParts, sayMedicines, scheduleOf, timesNamed } from "./paper";
import { formatComparison, type HistoryState } from "./history";
import type { MemoryState, MemorySuggestion } from "./memory";
import {
  asksAboutAmount, asksAboutSomethingElse, asksForInformation, asksForSchedule, asksPermission, asksPermissionToo, asksToChange,
} from "./questions";
import type { AgentReply, ReplyPart } from "./tools";

export type CheckedAnswer = {
  kind: AnswerKind;
  text: string;
  sources: PaperLine[];
  parts: AnswerPart[];
  offeredAction?: OfferedAction;
  memorySuggestion?: MemorySuggestion;
};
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
/** A8: reject a number followed by mg, ml, tablets, times, hours or days in a general answer. */
const DOSE_IN_GENERAL =
  /\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?|tablets?|tabs?|capsules?|caps?|pills?|times?|hours?|hrs?|days?|weeks?|मिलीग्राम|मिलीलीटर|गोली|गोलियाँ|बार|घंटे|दिन|மில்லி\s*கிராம்|மில்லி\s*லிட்டர்|மாத்திரை|முறை|மணி|நாட்கள்)(?![a-z])/iu;

export const fixed = (kind: AnswerKind, text: string): CheckedAnswer => ({ kind, text, sources: [], parts: [] });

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

/** What the patient is told, from a reply whose words are never used. */
export function checkReply(
  { action, parts }: AgentReply,
  asked: Asked,
  history?: HistoryState,
  actions?: ActionState,
  memory?: MemoryState,
): CheckedAnswer {
  const { question, medicines, language } = asked;
  const copy = askCopy(language);
  if (action === "urgent") return fixed("urgent", copy.urgent);
  if (history?.needsPerson || memory?.needsPerson) return fixed("clarify", copy.askPerson);
  if (memory?.suggestion) {
    const prompt = memory.suggestion.firstTimeExplanation
      ? `${copy.rememberPrompt(memory.suggestion.fact)} ${copy.rememberFirstTime}`
      : copy.rememberPrompt(memory.suggestion.fact);
    return { ...fixed("answer", prompt), memorySuggestion: memory.suggestion };
  }
  if (actions?.offeredAction) {
    const offerText = actions.offeredAction === "send_to_family" ? copy.offerSend : copy.offerReminder;
    return { ...fixed("answer", offerText), offeredAction: actions.offeredAction };
  }

  const fromPaper = parts.filter(({ source }) => source === "prescription");
  const cited = [...new Set(fromPaper.flatMap((part) => supportedBy(part, asked)))].sort((a, b) => a - b);
  const hasFactOrEpisode = Boolean(
    memory && (memory.facts.length > 0 || memory.episodes.length > 0 || memory.searched.length > 0),
  );
  const episodeOnly = Boolean(
    memory && memory.facts.length === 0 && (memory.episodes.length > 0 || memory.searched.some((s) => s.kind === "episode")),
  );
  const rawMemory = parts.filter(({ source }) => source === "memory");
  // General information rests on a lookup made this turn, and memory on an older prescription found this turn.
  const general = generalInformation(parts, asked);
  const hasHistoryResult = Boolean(history?.comparison || history?.noneFound);
  const memoryParts: AnswerPart[] = history?.comparison
    ? [{ source: "memory", text: formatComparison(history.comparison, language), sources: [] }]
    : history?.noneFound
      ? [{ source: "memory", text: copy.noOlderPrescription(history.person), sources: [] }]
      : hasFactOrEpisode
        ? rawMemory.flatMap((part) => {
            const trimmed = part.text.trim();
            if (!trimmed) return [];
            if (episodeOnly && (DOSE_IN_GENERAL.test(trimmed) || DOSE_IN_GENERAL.test(canonicalInstruction(trimmed.normalize("NFC"))))) {
              return [];
            }
            return [{ source: "memory" as const, text: trimmed, sources: [] }];
          })
        : [];
  const hasRejectedGeneral = parts.some(({ source }) => source === "general") && !general.parts.length;
  const hasRejectedMemory = hasHistoryResult
    ? false
    : hasFactOrEpisode
      ? rawMemory.length > memoryParts.length
      : rawMemory.length > 0;
  const isUnsourced = hasRejectedGeneral || hasRejectedMemory;
  const needsGeneralEnding = isUnsourced || general.parts.length > 0;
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
  if (!sourced.length) return needsGeneralEnding ? joined(general.kind, general.parts, general.ending) : fixed("refusal", copy.refusal);
  return joined("answer", [...sourced, ...general.parts], needsGeneralEnding ? general.ending : null);
}
