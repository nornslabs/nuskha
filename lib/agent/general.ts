// General information in a reply: only from what was looked up this turn, and with the
// app's sentence that has to follow it. The model's own words for it are never used
// (R12.20, R12.22).
import { askCopy } from "@/lib/answer/copy";
import { withoutMedicineNames } from "@/lib/answer/grounding";
import { lookupCopy } from "@/lib/medicine-info/copy";
import { spokenName } from "@/lib/medicine-info/on-paper";
import { holdsDose } from "@/lib/medicine-info/phrases";
import type { AnswerKind, AnswerPart, Language, Medicine } from "@/lib/records";
import type { LookedUp } from "./lookup";
import { medicinesAsked } from "./question-medicine";
import { asksForInformation, isBeyondTheLookup, THE_MEDICINE } from "./questions";
import type { ReplyPart } from "./tools";

export type General = { kind: AnswerKind; parts: AnswerPart[]; ending: string };
type Asked = {
  question: string;
  medicines: Medicine[];
  language: Language;
  /** The medicines looked up this turn. */
  lookedUp: readonly LookedUp[];
};

/** Which looked-up medicines the reply is about: those it cites, or all when it cites none. A part that holds a dose is removed. */
function citedLookups(written: ReplyPart[], { lookedUp }: Asked, isAboutAll: boolean): readonly LookedUp[] {
  if (!written.length) return isAboutAll ? lookedUp : [];
  const sound = written.filter(({ text }) => !holdsDose(text));
  if (sound.some(({ medicineIndexes }) => !medicineIndexes.length)) return lookedUp;
  const cited = sound.flatMap(({ medicineIndexes }) => medicineIndexes);
  return lookedUp.filter(({ index }) => cited.includes(index));
}

export function generalInformation(parts: ReplyPart[], asked: Asked): General {
  const { question, medicines, language } = asked;
  const copy = { ...askCopy(language), ...lookupCopy(language) };
  const none: General = { kind: "no_info", parts: [], ending: copy.noInfo };
  if (isBeyondTheLookup(withoutMedicineNames(medicines, question, THE_MEDICINE))) return none;
  const { named, others, mayBeAnother } = medicinesAsked(question, medicines);
  if (mayBeAnother || (others.length && !named.length)) return none;

  const written = parts.filter(({ source }) => source === "general");
  const about = citedLookups(written, asked, asksForInformation(question))
    .filter(({ index }) => !named.length || named.includes(index));
  const found = about.flatMap((one) => (one.status === "found" && !holdsDose(one.text) ? [one] : []));
  if (!found.length) {
    return about.some(({ status }) => status === "unavailable") ? { kind: "unavailable", parts: [], ending: copy.unavailable } : none;
  }

  // Said by name, since "this medicine" would seem to be the one that was found.
  const notFound = [...new Set([...named, ...about.map(({ index }) => index)])]
    .filter((index) => !found.some((one) => one.index === index));
  const isUnavailable = (index: number) => about.some((one) => one.index === index && one.status === "unavailable");
  const missing = [
    ...notFound.map((index) => {
      const name = spokenName(medicines[index]);
      if (isUnavailable(index)) return copy.unavailable;
      return name ? copy.noInfoAbout(name) : copy.noInfo;
    }),
    ...others.map(copy.noInfoAbout),
  ];
  const disclaimer = found.some(({ source }) => source === "by_hand") ? copy.disclaimerByHand : copy.disclaimer;
  return {
    kind: "answer",
    parts: found.map(({ text }) => ({ source: "general", text, sources: [] })),
    ending: [disclaimer, ...new Set(missing)].join(" "),
  };
}
