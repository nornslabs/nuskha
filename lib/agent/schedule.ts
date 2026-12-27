// When a medicine is taken: as the paper says, and whether a text says the same.
import { timesOfDayIn } from "@/lib/explain/facts";
import { foodTiming } from "@/lib/food-words";
import { isUnclear } from "@/lib/field-state";
import { canonicalInstruction, type Timing } from "@/lib/normalise";
import { certainMedicine, valuesOf } from "@/lib/readable";
import type { Field, Language, Medicine } from "@/lib/records";
import { howOftenIn, type Stated } from "./how-often";

type TimesOfDay = readonly [boolean, boolean, boolean];

export type Schedule = {
  /** How many times a day, or null when the paper does not clearly say. */
  timesADay: number | null;
  tabletsADay: number | null;
  /** Morning, noon and night, where the paper names them. */
  timesOfDay: TimesOfDay;
  /** Null when no timing is written, or it is unclear; "other" for words the app cannot class. */
  food: Timing | "other" | null;
};

const sure = <T>({ value, state }: Field<T>): T | null => (state === "ok" ? value : null);

function foodOf({ foodTiming: field }: Medicine, written: string): Schedule["food"] {
  const value = sure(field);
  if (!value) return isUnclear(field) ? null : foodTiming(written);
  const word = value.trim().toLowerCase();
  if (word === "before") return "Before";
  if (word === "after") return "After";
  return foodTiming(value) ?? "other";
}

/** Only what was read with confidence. Half a tablet twice a day is still twice a day. */
export function scheduleOf(medicine: Medicine, language: Language): Schedule {
  const certain = certainMedicine(medicine);
  const written = valuesOf(certain);
  const food = foodOf(certain, written);
  const boxes = sure(certain.boxes);
  if (sure(certain.whenNeeded)) {
    return { timesADay: null, tabletsADay: null, timesOfDay: timesNamed(written, language), food };
  }
  if (boxes) {
    return {
      timesADay: boxes.filter((amount) => amount > 0).length || null,
      tabletsADay: boxes.reduce((total, amount) => total + amount, 0),
      timesOfDay: [boxes[0] > 0, boxes[1] > 0, boxes[2] > 0],
      food,
    };
  }
  const times = sure(certain.timesPerDay);
  const dose = certain.dose.value === null && !isUnclear(certain.dose) ? 1 : Number.parseFloat(certain.dose.value ?? "");
  return {
    timesADay: times,
    tabletsADay: times === null || Number.isNaN(dose) ? null : times * dose,
    timesOfDay: timesNamed(written, language),
    food,
  };
}

/** Times of day named in a text, in its own language or in English. */
export function timesNamed(text: string, language: Language): TimesOfDay {
  // Hindi for "included" starts like its word for "evening".
  const words = text.normalize("NFC").replace(/शामिल/gu, " ");
  const own = timesOfDayIn(words, language);
  const english = timesOfDayIn(words, "en-IN");
  return [own[0] || english[0], own[1] || english[1], own[2] || english[2]];
}

/** Every name a text uses for a medicine, with the medicines that name could mean. */
type Mention = { start: number; end: number; indexes: number[] };

const NAME_PREFIX = /^(?:tab|tabs|tablet|cap|caps|capsule|syp|syrup|syr|inj|injection)\b\.?\s*/i;
const SHORTEST_NAME = 3;

const namesOf = ({ name, genericName }: Medicine) =>
  [name.value, genericName.value]
    .flatMap((value) => (value ? [value, value.replace(NAME_PREFIX, "")] : []))
    .map((value) => canonicalInstruction(value).trim().toLocaleLowerCase())
    .filter((value) => value.length >= SHORTEST_NAME);

export function mentionsIn(text: string, medicines: Medicine[]): Mention[] {
  const lower = text.toLocaleLowerCase();
  const names = [...new Set(medicines.flatMap(namesOf))].sort((a, b) => b.length - a.length);
  let mentions: Mention[] = [];
  for (const name of names) {
    const indexes = medicines.flatMap((medicine, index) => (namesOf(medicine).includes(name) ? [index] : []));
    for (let start = lower.indexOf(name); start !== -1; start = lower.indexOf(name, start + name.length)) {
      const end = start + name.length;
      // The longest name wins: "Metformin SR" is not also "Metformin".
      if (!mentions.some((other) => start < other.end && end > other.start)) mentions = [...mentions, { start, end, indexes }];
    }
  }
  return mentions.sort((a, b) => a.start - b.start);
}

/** A text with every medicine's name taken out, and all else where it was. */
export const withoutNames = (text: string, mentions: Mention[]) =>
  mentions.reduce((left, { start, end }) => left.slice(0, start) + " ".repeat(end - start) + left.slice(end), text);

type Said = { stated: Stated[]; timesOfDay: TimesOfDay; food: Timing | null };
/** Something said of each of `subjects`. A subject is the medicines its name could mean. */
type Statement = Said & { subjects: number[][] };

const DOSE_STRENGTH = /\d+(?:\.\d+)?\s*(?:mg|mcg|µg|g|gm|ml|iu|%)(?![a-z])/giu;
/** More words than "and" between two names, and the first one stands alone. */
const JOINING_WORDS = 3;

function saidIn(text: string, language: Language): Said {
  const timesOfDay = timesNamed(text, language);
  return { stated: howOftenIn(text, timesOfDay.some(Boolean)), timesOfDay, food: foodTiming(text) };
}

const saysAnything = ({ stated, timesOfDay, food }: Said) =>
  stated.length > 0 || timesOfDay.some(Boolean) || food !== null;

function isOnlyJoining(text: string, said: Said): boolean {
  const rest = text.replace(DOSE_STRENGTH, " ");
  return !saysAnything(said) && !/\d/.test(rest) && (rest.match(/[\p{L}\p{M}]+/gu) ?? []).length <= JOINING_WORDS;
}

/**
 * What a text says about when to take each medicine. Words after a name are about
 * it, up to the next name. Words before the first name of a sentence are about all
 * in it, and a sentence with no name goes on about those of the one before.
 */
function statementsIn(text: string, medicines: Medicine[], cited: number[], language: Language): Statement[] {
  let about = cited.map((index) => [index]);
  let statements: Statement[] = [];
  for (const sentence of text.split(/(?<=[.!?।;])(?=\s)|\n/u)) {
    const mentions = mentionsIn(sentence, medicines);
    if (mentions.length) about = mentions.map(({ indexes }) => indexes);
    if (new Set(about.map(String)).size === 1) {
      // About one medicine all through, such as "one Metformin tablet a day".
      const said = saidIn(withoutNames(sentence, mentions).replace(/\s+/gu, " "), language);
      if (saysAnything(said)) statements = [...statements, { ...said, subjects: about }];
      continue;
    }
    const before = saidIn(sentence.slice(0, mentions[0]?.start ?? sentence.length), language);
    if (saysAnything(before)) statements = [...statements, { ...before, subjects: about }];

    let waiting: number[][] = [];
    mentions.forEach(({ end, indexes }, at) => {
      const words = sentence.slice(end, mentions[at + 1]?.start ?? sentence.length);
      const said = saidIn(words, language);
      waiting = [...waiting, indexes];
      if (saysAnything(said)) statements = [...statements, { ...said, subjects: waiting }];
      if (!isOnlyJoining(words, said)) waiting = [];
    });
  }
  return statements;
}

function agrees({ stated, timesOfDay, food }: Said, schedule: Schedule): boolean {
  const counted = stated.every(({ kind, count }) =>
    kind !== "not daily" && count === (kind === "times" ? schedule.timesADay : schedule.tabletsADay));
  const named = timesOfDay.every((said, time) => !said || schedule.timesOfDay[time]);
  return counted && named && (food === null || food === schedule.food);
}

/** Naming the morning alone, for a medicine taken morning and night, is a wrong dose. */
function namesEveryTime(statements: Statement[], index: number, schedule: Schedule): boolean {
  const own = statements.filter(({ subjects }) => subjects.some((subject) => subject.includes(index)));
  const named = [0, 1, 2].map((time) => own.some(({ timesOfDay }) => timesOfDay[time]));
  const counted = own.some(({ stated }) => stated.some(({ kind }) => kind === "times"));
  return !named.some(Boolean) || counted || schedule.timesOfDay.every((due, time) => !due || named[time]);
}

export type ScheduleCheck = { agrees: boolean; says: boolean; stated: Stated[] };

/**
 * Whether all a text says about how often, which times of day and food is what the
 * paper says of the medicine it is said of. `says`: whether it says any of it.
 */
export function checkSchedule(text: string, medicines: Medicine[], cited: number[], language: Language): ScheduleCheck {
  const schedules = medicines.map((medicine) => scheduleOf(medicine, language));
  const statements = statementsIn(text, medicines, cited, language);
  const right = statements.every((statement) =>
    statement.subjects.every((subject) => subject.some((index) => agrees(statement, schedules[index]))));
  const complete = cited.every((index) => namesEveryTime(statements, index, schedules[index]));
  return {
    agrees: right && complete,
    says: statements.length > 0,
    stated: howOftenIn(text, timesNamed(text, language).some(Boolean)),
  };
}
