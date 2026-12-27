// The safety check (A8). The model chooses what to do and which medicines it is about.
// None of its words are passed on: the app writes them from the record.
import { askCopy } from "@/lib/answer/copy";
import { hasUnsupportedNumber, questionMedicineIndexes, withoutMedicineNames } from "@/lib/answer/grounding";
import { foodTiming } from "@/lib/food-words";
import { canonicalInstruction } from "@/lib/normalise";
import type { AnswerKind, AnswerPart, Language, Medicine, OfferedAction, PaperLine } from "@/lib/records";
import type { ActionState } from "./actions";
import { paperParts, sayMedicines, scheduleOf, timesNamed } from "./paper";
import { formatComparison, type HistoryState } from "./history";
import type { LookupState } from "./lookup";
import type { MemoryState, MemorySuggestion } from "./memory";
import {
  asksAboutAmount, asksAboutSomethingElse, asksForInformation, asksForSchedule, asksPermission, asksToChange,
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
type Asked = { question: string; medicines: Medicine[]; language: Language };

/** More medicines than this are too many to read out before saying "ask your pharmacist". */
const MAX_REPEATED = 3;
const STRENGTH = /\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?)(?![a-z])/giu;
/** A8: reject a number followed by mg, ml, tablets, times, hours or days in a general answer. */
const DOSE_IN_GENERAL =
  /\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?|tablets?|tabs?|capsules?|caps?|pills?|times?|hours?|hrs?|days?|weeks?|मिलीग्राम|मिलीलीटर|गोली|गोलियाँ|बार|घंटे|दिन|மில்லி\s*கிராம்|மில்லி\s*லிட்டர்|மாத்திரை|முறை|மணி|நாட்கள்)(?![a-z])/iu;
const PERSONAL_DIAGNOSIS = /\b(?:you have|your doctor (?:gave|prescribed|ordered) you|for your (?:condition|illness|disease))\b/i;

const fixed = (kind: AnswerKind, text: string): CheckedAnswer => ({ kind, text, sources: [], parts: [] });

/** What the paper says, then the app's own sentence. What is shown, saved and spoken is this one text. */
function joined(kind: AnswerKind, fromPaper: AnswerPart[], ending: string | null): CheckedAnswer {
  if (!fromPaper.length) return fixed(kind, ending ?? "");
  const parts = ending ? [...fromPaper, { source: null, text: ending, sources: [] }] : fromPaper;
  return { kind, text: parts.map(({ text }) => text).join(" "), sources: fromPaper.flatMap(({ sources }) => sources), parts };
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

function validGeneralText(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const normalized = canonicalInstruction(trimmed.normalize("NFC"));
  if (DOSE_IN_GENERAL.test(trimmed) || DOSE_IN_GENERAL.test(normalized)) return null;
  if (PERSONAL_DIAGNOSIS.test(trimmed)) return null;
  return trimmed;
}

/** What the patient is told, from a reply whose words are never used. */
export function checkReply(
  { action, parts }: AgentReply,
  asked: Asked,
  history?: HistoryState,
  actions?: ActionState,
  lookup?: LookupState,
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
  const hasLookup = Boolean(lookup?.found.length);
  const rawGeneral = parts.filter(({ source }) => source === "general");
  const generalParts: AnswerPart[] = hasLookup
    ? rawGeneral.flatMap((part) => {
        const safe = validGeneralText(part.text);
        return safe ? [{ source: "general" as const, text: safe, sources: [] }] : [];
      })
    : [];
  const hasRejectedGeneral = rawGeneral.length > generalParts.length;
  const hasRejectedMemory = rawMemory.length > memoryParts.length;
  const isUnsourced = hasRejectedGeneral || hasRejectedMemory;
  const repeated = (indexes: number[]) => indexes.length > MAX_REPEATED ? [] : paperParts(medicines, indexes, language);

  if (asksToChange(question)) return joined("consult", repeated(cited), copy.consult);
  if (asksForInformation(question)) {
    if (generalParts.length) {
      const combined = [...(asksForSchedule(question) ? repeated(cited) : []), ...generalParts];
      return joined("answer", combined, isUnsourced ? copy.noInfo : null);
    }
    return joined("no_info", asksForSchedule(question) ? repeated(cited) : [], copy.noInfo);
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
  if (isUnsourced && !fromPaper.length && !memoryParts.length && !generalParts.length) return fixed("no_info", copy.noInfo);
  if (isPermission && !paperPermits(asked, cited)) return consult();
  if (memoryParts.length || generalParts.length) {
    const combined = [...(cited.length ? answered(asked, cited) : []), ...memoryParts, ...generalParts];
    return joined("answer", combined, isUnsourced ? copy.noInfo : null);
  }
  if (!cited.length) return isUnsourced ? fixed("no_info", copy.noInfo) : fixed("refusal", copy.refusal);
  return joined("answer", answered(asked, cited), isUnsourced ? copy.noInfo : null);
}
