import { confidenceState, type ConfidenceState } from "@/lib/confidence";
import type { Field, Medicine } from "@/lib/records";
import { canonicalInstruction, normalise } from "@/lib/normalise";
import { isCommand } from "@/lib/readable";

type RecordValue = Record<string, unknown>;

function record(value: unknown): RecordValue {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : {};
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function confidence(annotations: RecordValue, key: string): number | undefined {
  const value = record(annotations[key]).confidence;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function field<T>(value: T | null, score: number | undefined): Field<T> {
  return { value, state: value === null ? "missing" : confidenceState(score) };
}

/** To be confirmed, unless it was read so poorly that it is not clear at all. */
function doubted(score: number | undefined): ConfidenceState {
  return confidenceState(score) === "missing" ? "missing" : "check";
}

function fieldFromText(value: unknown, score: number | undefined): Field<string> {
  return field(stringValue(value), score);
}

function parsedDays(value: string | null): number | null {
  if (!value) return null;
  return normalise(value).days;
}

function frequencyFromLine(value: string | null): string | null {
  if (!value) return null;
  const match = /\b(?:\d+(?:\/\d+)?-\d+(?:\/\d+)?-\d+(?:\/\d+)?(?:-\d+(?:\/\d+)?)?|OD|BD|BID|TDS|TID|QID|HS|SOS|PRN)\b/i.exec(canonicalInstruction(value));
  return match?.[0] ?? null;
}

/** The line, with how often added when the paper wrote that on a line of its own. */
function withFrequency(line: string, written: string | null): string {
  if (!written || isCommand(written)) return line;
  const included = canonicalInstruction(line).toUpperCase().includes(canonicalInstruction(written).toUpperCase());
  return included ? line : `${line} ${written}`;
}

function foodValue(value: string | null): string | null {
  if (!value) return null;
  return normalise(value).foodTiming ?? value;
}

type BoundingBox = { x: number; y: number; width: number; height: number };

function normalizeCoord(n: number, scale: number): number {
  return Math.round(Math.max(0, Math.min(1, n / scale)) * 10_000) / 10_000;
}

function parseBox(raw: unknown): BoundingBox | null {
  if (Array.isArray(raw) && raw.length === 4 && raw.every((n) => typeof n === "number" && Number.isFinite(n))) {
    const [x1, y1, x2, y2] = raw as number[];
    const scale = Math.max(x1, y1, x2, y2) > 1 ? 1000 : 1;
    const x = normalizeCoord(Math.min(x1, x2), scale);
    const y = normalizeCoord(Math.min(y1, y2), scale);
    const width = normalizeCoord(Math.abs(x2 - x1), scale);
    const height = normalizeCoord(Math.abs(y2 - y1), scale);
    return width > 0 && height > 0 ? { x, y, width, height } : null;
  }
  const obj = record(raw);
  if (
    typeof obj.x === "number" &&
    typeof obj.y === "number" &&
    typeof obj.width === "number" &&
    typeof obj.height === "number"
  ) {
    const scale = Math.max(obj.x, obj.y, obj.width, obj.height) > 1 ? 1000 : 1;
    const x = normalizeCoord(obj.x, scale);
    const y = normalizeCoord(obj.y, scale);
    const width = normalizeCoord(obj.width, scale);
    const height = normalizeCoord(obj.height, scale);
    return width > 0 && height > 0 ? { x, y, width, height } : null;
  }
  if (
    typeof obj.left === "number" &&
    typeof obj.top === "number" &&
    typeof obj.right === "number" &&
    typeof obj.bottom === "number"
  ) {
    const scale = Math.max(obj.left, obj.top, obj.right, obj.bottom) > 1 ? 1000 : 1;
    const x = normalizeCoord(obj.left, scale);
    const y = normalizeCoord(obj.top, scale);
    const width = normalizeCoord(obj.right - obj.left, scale);
    const height = normalizeCoord(obj.bottom - obj.top, scale);
    return width > 0 && height > 0 ? { x, y, width, height } : null;
  }
  return null;
}

function extractBbox(annotations: RecordValue): BoundingBox | null {
  for (const key of ["original_line", "name"]) {
    const fieldAnn = record(annotations[key]);
    for (const boxKey of ["bbox", "bounding_box", "boundingBox", "box"]) {
      const parsed = parseBox(fieldAnn[boxKey]);
      if (parsed) return parsed;
    }
  }
  return null;
}

function medicineFromResult(value: unknown, annotation: unknown): Medicine {
  const result = record(value);
  const annotations = record(annotation);
  const originalLine = stringValue(result.original_line);
  const writtenFrequency = stringValue(result.frequency);
  const writtenFoodTiming = stringValue(result.food_timing);
  const writtenDays = stringValue(result.days);
  // Shorthand is not taken from a line that also gives a model orders.
  const instructionLine = originalLine && !isCommand(originalLine) ? originalLine : null;
  const instructionText = instructionLine
    ? withFrequency(instructionLine, writtenFrequency)
    : [writtenFrequency, writtenFoodTiming, writtenDays].filter(Boolean).join(" ");
  const instruction = normalise(instructionText);

  const frequencyScore = confidence(annotations, "frequency") ?? confidence(annotations, "original_line");
  const frequencyValue = writtenFrequency ?? frequencyFromLine(instructionLine);
  /** The state of the frequency, and of what is worked out from it. */
  const instructionState = (value: unknown): ConfidenceState =>
    instruction.check && frequencyValue ? doubted(frequencyScore) : field(value, frequencyScore).state;
  const whenNeeded = instruction.whenNeeded || instruction.timesPerDay !== null ? instruction.whenNeeded : null;

  const extractedDays = parsedDays(writtenDays);
  const lineDays = instruction.days;
  const daysValue = extractedDays ?? lineDays;
  const daysScore = confidence(annotations, "days") ?? (lineDays === null ? undefined : confidence(annotations, "original_line"));
  const rawDaysUnparsed = writtenDays !== null && extractedDays === null;

  const extractedFood = foodValue(writtenFoodTiming);
  const food = extractedFood ?? instruction.foodTiming;
  const foodScore = confidence(annotations, "food_timing") ?? (instruction.foodTiming === null ? undefined : confidence(annotations, "original_line"));

  const lineScore = confidence(annotations, "original_line");
  const medicine: Medicine = {
    name: fieldFromText(result.name, confidence(annotations, "name") ?? lineScore),
    genericName: fieldFromText(result.generic_name, confidence(annotations, "generic_name") ?? lineScore),
    strength: fieldFromText(result.strength, confidence(annotations, "strength") ?? lineScore),
    form: fieldFromText(result.form, confidence(annotations, "form") ?? lineScore),
    dose: fieldFromText(result.dose, confidence(annotations, "dose") ?? lineScore),
    frequency: {
      value: frequencyValue,
      state: frequencyValue === null ? "missing" : instructionState(frequencyValue),
    },
    timesPerDay: { value: instruction.timesPerDay, state: instructionState(instruction.timesPerDay) },
    boxes: { value: instruction.boxes, state: instructionState(instruction.boxes) },
    whenNeeded: { value: whenNeeded, state: instructionState(whenNeeded) },
    foodTiming: field(food, foodScore),
    days: {
      value: daysValue,
      state: rawDaysUnparsed ? doubted(daysScore) : field(daysValue, daysScore).state,
    },
    otherInstructions: fieldFromText(result.other_instructions, confidence(annotations, "other_instructions")),
    originalLine: fieldFromText(originalLine, confidence(annotations, "original_line")),
    bbox: extractBbox(annotations),
    spokenSentence: null,
    clipPath: null,
  };

  return medicine;
}

/** Validate the result envelope and retain only fields asked for in the schema. */
export function medicinesFromExtraction(extraction: unknown): Medicine[] {
  const envelope = record(extraction);
  const result = record(envelope.result);
  const annotations = record(envelope.annotations);
  if (!Array.isArray(result.medicines)) return [];
  const annotationMedicines = Array.isArray(annotations.medicines) ? annotations.medicines : [];
  return result.medicines.map((medicine, index) => medicineFromResult(medicine, annotationMedicines[index]));
}
