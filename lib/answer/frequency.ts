// Whether an answer says how often a medicine is taken otherwise than the paper does (#211).
import { scheduleOf, timesNamed } from "@/lib/agent/paper";
import { canonicalInstruction } from "@/lib/normalise";
import type { Medicine } from "@/lib/records";
import { howOftenIn, type Stated } from "./how-often";

type Mention = { start: number; end: number; index: number };

const statedIn = (text: string): Stated[] => howOftenIn(text, timesNamed(text).some(Boolean));

function mentionsOf(text: string, medicines: Medicine[], cited: number[]): Mention[] {
  const lower = text.toLocaleLowerCase();
  return cited
    .flatMap((index) => {
      const name = canonicalInstruction(medicines[index].name.value ?? "").trim().toLocaleLowerCase();
      if (!name) return [];
      const around = lower.split(name).slice(0, -1);
      return around.map((_, at) => {
        const start = around.slice(0, at + 1).join(name).length;
        return { start, end: start + name.length, index };
      });
    })
    .sort((a, b) => a.start - b.start);
}

/** Only a frequency the paper clearly gives can be contradicted. */
function contradicts({ kind, count }: Stated, medicine: Medicine): boolean {
  const { timesADay, amounts } = scheduleOf(medicine);
  if (timesADay === null) return false;
  if (kind === "not daily") return true;
  const tabletsADay = amounts?.reduce((sum, amount) => sum + amount, 0) ?? timesADay;
  return count !== (kind === "times" ? timesADay : tabletsADay);
}

/**
 * Whether a frequency in the text is wrong for a medicine it may be about, or cannot
 * be matched to one. In doubt this says yes: the answer is then written from the
 * record, which is right either way.
 */
export function contradictsFrequency(answer: string, medicines: Medicine[], cited: number[]): boolean {
  const text = canonicalInstruction(answer.normalize("NFC"));
  const mentions = mentionsOf(text, medicines, cited);
  // Closed up, so that "1 tablet of Metformin 500 mg daily" is read as "1 tablet of 500 mg daily".
  const withoutNames = mentions
    .reduceRight((left, { start, end }) => `${left.slice(0, start)} ${left.slice(end)}`, text)
    .replace(/\s+/gu, " ");
  const all = statedIn(withoutNames);
  const isWrongFor = (stated: Stated[], indexes: number[]) =>
    stated.some((one) => indexes.some((index) => contradicts(one, medicines[index])));
  if (cited.length === 1 || !mentions.length) return isWrongFor(all, cited);

  // Words after a name are about it, and about the names just before it with nothing said of them yet.
  const before = statedIn(text.slice(0, mentions[0].start));
  if (isWrongFor(before, cited)) return true;
  let waiting: number[] = [];
  let matched = before.length;
  for (const [at, { end, index }] of mentions.entries()) {
    const words = text.slice(end, mentions[at + 1]?.start);
    const stated = statedIn(words);
    waiting = [...waiting, index];
    if (isWrongFor(stated, waiting)) return true;
    // "Once in the morning and once at night" has said it too.
    if (stated.length || timesNamed(words).some(Boolean)) waiting = [];
    matched += stated.length;
  }
  // "One Metformin tablet daily": the name splits the words that say how often.
  return all.length > matched;
}
