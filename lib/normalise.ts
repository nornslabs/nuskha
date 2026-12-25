import { foodTiming } from "@/lib/food-words";

export type Boxes = [number, number, number];
export type Timing = "Before" | "After";
export type NormalisedInstruction = {
  timesPerDay: number | null;
  boxes: Boxes | null;
  whenNeeded: boolean;
  foodTiming: Timing | null;
  days: number | null;
  check: boolean;
};

function amount(value: string): number | null {
  const fraction = /^(\d+)\/(\d+)$/.exec(value);
  if (fraction) {
    const numerator = Number(fraction[1]);
    const denominator = Number(fraction[2]);
    return denominator > 0 ? numerator / denominator : null;
  }
  return /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : null;
}

const SCRIPT_ZEROS = [0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];

/** The same instruction, with Indian digits, spaced or dotted shorthand written one way. */
export function canonicalInstruction(text: string): string {
  return Array.from(text, (character) => {
    const point = character.codePointAt(0)!;
    const zero = SCRIPT_ZEROS.find((start) => point >= start && point <= start + 9);
    return zero === undefined ? character : String(point - zero);
  })
    .join("")
    .replace(/(\d)\s*[-–—+]\s*(?=\d)/g, "$1-")
    .replace(/\b(?:[a-z]\.){1,3}[a-z]\b\.?|\b(?:[a-z]\.){2,}/gi, (code) => code.replace(/\./g, ""));
}

// Anything that is not every day is never counted (product rules: written text, check).
const NOT_DAILY = /\b(?:ALTERNATE|EVERY OTHER|WEEKLY|WEEK|MONTHLY)\b/;

/** "every 8 hours", "q12h", "6 hourly": only intervals that divide a day evenly. */
function intervalTimes(text: string): number | null {
  const match = /\b(?:EVERY|Q)\s*(\d+)\s*(?:HOURS?|HRS?|H)\b|\b(\d+)\s*(?:HOURLY|HRLY)\b/.exec(text);
  const hours = Number(match?.[1] ?? match?.[2]);
  return hours > 0 && 24 % hours === 0 ? 24 / hours : null;
}

/** A bare "daily" is once, unless the line hints at more than one dose. */
function isOnceDaily(text: string): boolean {
  const several = /\bTIMES\b|\bHOUR|\b(?:[2-9]|\d{2,})\s*(?:TAB(?:LET)?|CAP(?:SULE)?|DOSE)S?\b/;
  return /\bDAILY\b/.test(text) && !several.test(text);
}

function frequency(text: string): Pick<NormalisedInstruction, "timesPerDay" | "boxes" | "whenNeeded" | "check"> {
  const normalized = canonicalInstruction(text).toUpperCase().replace(/\s+/g, " ");
  if (/\b(?:SOS|PRN|AS NEEDED|WHEN NEEDED)\b/.test(normalized)) {
    return { timesPerDay: null, boxes: null, whenNeeded: true, check: false };
  }

  if (NOT_DAILY.test(normalized)) {
    return { timesPerDay: null, boxes: null, whenNeeded: false, check: true };
  }

  const boxPattern = /(?<![\d/.-])(\d+(?:\/\d+)?)-(\d+(?:\/\d+)?)-(\d+(?:\/\d+)?)(?![\d/-]|\.\d)/.exec(normalized);
  if (boxPattern) {
    const boxes = boxPattern.slice(1).map(amount);
    if (boxes.every((value) => value !== null)) {
      const values = boxes as Boxes;
      return {
        timesPerDay: values.reduce((total, value) => total + value, 0),
        boxes: values,
        whenNeeded: false,
        check: false,
      };
    }
  }

  const fourOrMore = /(?:^|\s)(?:\d+(?:\/\d+)?-){3,}\d+(?:\/\d+)?(?:\s|$)/.exec(normalized);
  if (fourOrMore) {
    const count = fourOrMore[0].trim().split("-").length;
    return { timesPerDay: count, boxes: null, whenNeeded: false, check: true };
  }

  const codes: Array<[RegExp, number, Boxes | null]> = [
    [/\b(?:1\s*)?HS\b|\b(?:AT BEDTIME|BEDTIME)\b/, 1, [0, 0, 1]],
    [/\b(?:1\s*)?OD\b|\b(?:ONCE DAILY|ONCE A DAY|1 TIMES? DAILY|1 TIMES? A DAY)\b/, 1, null],
    [/\b(?:1\s*)?(?:BD|BID)\b|\b(?:TWICE DAILY|TWICE A DAY|2 TIMES DAILY|2 TIMES A DAY)\b/, 2, null],
    [/\b(?:1\s*)?(?:TDS|TID)\b|\b(?:THRICE DAILY|THRICE A DAY|THREE TIMES DAILY|THREE TIMES A DAY|3 TIMES DAILY|3 TIMES A DAY)\b/, 3, null],
    [/\b(?:1\s*)?QID\b|\b(?:FOUR TIMES DAILY|FOUR TIMES A DAY|4 TIMES DAILY|4 TIMES A DAY)\b/, 4, null],
  ];
  const found = codes.filter(([pattern]) => pattern.test(normalized));
  // "BD at bedtime" says two things: neither is drawn or counted.
  if (new Set(found.map(([, times]) => times)).size > 1) return { timesPerDay: null, boxes: null, whenNeeded: false, check: true };
  const [match] = found;
  if (match) return { timesPerDay: match[1], boxes: match[2], whenNeeded: false, check: false };

  const times = intervalTimes(normalized) ?? (isOnceDaily(normalized) ? 1 : null);
  return { timesPerDay: times, boxes: null, whenNeeded: false, check: times === null };
}

// A number then "days" in an Indian script. "1 दिन में 2 बार" is how often, not how long.
const LOCAL_DAYS =
  /(\d+)\s*(?:दिनों|दिन|দিন|दिवस|நாட்கள்|நாள்|రోజులు|రోజు|ದಿನಗಳು|ದಿನ|દિવસ|ਦਿਨ|ദിവസം|ଦିନ)(?![\p{L}\p{M}])(?!\s*(?:में|मे|मधून|માં|ਵਿੱਚ|ਵਿਚ))/u;

function duration(written: string): number | null {
  const text = canonicalInstruction(written);
  const fraction = /(?:\bx\s*)?(\d+)\s*\/\s*7\b/i.exec(text);
  if (fraction) return Number(fraction[1]);
  const days = /(?:\bx\s*)?(\d+)\s*(?:days?|d)\b/i.exec(text);
  const found = days ?? LOCAL_DAYS.exec(text.normalize("NFC"));
  return found ? Number(found[1]) : null;
}

/** Extract only the small set of shorthand mappings approved by the product rules. */
export function normalise(text: string): NormalisedInstruction {
  const parsedFrequency = frequency(text);
  return {
    ...parsedFrequency,
    foodTiming: foodTiming(text),
    days: duration(text),
  };
}
