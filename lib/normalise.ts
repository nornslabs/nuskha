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

function frequency(text: string): Pick<NormalisedInstruction, "timesPerDay" | "boxes" | "whenNeeded" | "check"> {
  const normalized = text.toUpperCase().replace(/\s+/g, " ");
  if (/\b(?:SOS|PRN|AS NEEDED|WHEN NEEDED)\b/.test(normalized)) {
    return { timesPerDay: null, boxes: null, whenNeeded: true, check: false };
  }

  const boxPattern = /(?:^|\s)(\d+(?:\/\d+)?)-(\d+(?:\/\d+)?)-(\d+(?:\/\d+)?)(?:\s|$)/.exec(normalized);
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
    [/\b(?:HS|AT BEDTIME|BEDTIME)\b/, 1, [0, 0, 1]],
    [/\b(?:OD|ONCE DAILY|ONCE A DAY)\b/, 1, null],
    [/\b(?:BD|BID|TWICE DAILY|TWICE A DAY)\b/, 2, null],
    [/\b(?:TDS|TID|THREE TIMES DAILY|THREE TIMES A DAY)\b/, 3, null],
    [/\b(?:QID|FOUR TIMES DAILY|FOUR TIMES A DAY)\b/, 4, null],
  ];
  const match = codes.find(([pattern]) => pattern.test(normalized));
  return match
    ? { timesPerDay: match[1], boxes: match[2], whenNeeded: false, check: false }
    : { timesPerDay: null, boxes: null, whenNeeded: false, check: true };
}

function food(text: string): Timing | null {
  const normalized = text.toUpperCase();
  if (/\b(?:BF|BEFORE FOOD|BEFORE MEALS?)\b/.test(normalized)) return "Before";
  if (/\b(?:PC|AFTER FOOD|AFTER MEALS?)\b/.test(normalized)) return "After";
  return null;
}

function duration(text: string): number | null {
  const fraction = /(?:\bx\s*)?(\d+)\s*\/\s*7\b/i.exec(text);
  if (fraction) return Number(fraction[1]);
  const days = /(?:\bx\s*)?(\d+)\s*(?:days?|d)\b/i.exec(text);
  return days ? Number(days[1]) : null;
}

/** Extract only the small set of shorthand mappings approved by the product rules. */
export function normalise(text: string): NormalisedInstruction {
  const parsedFrequency = frequency(text);
  return {
    ...parsedFrequency,
    foodTiming: food(text),
    days: duration(text),
  };
}
