import { confidenceState } from "@/lib/confidence";
import type { Field, Medicine } from "@/lib/records";
import { canonicalInstruction, normalise } from "@/lib/normalise";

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

function foodValue(value: string | null): string | null {
  if (!value) return null;
  return normalise(value).foodTiming ?? value;
}

function medicineFromResult(value: unknown, annotation: unknown): Medicine {
  const result = record(value);
  const annotations = record(annotation);
  const originalLine = stringValue(result.original_line);
  const writtenFrequency = stringValue(result.frequency);
  const writtenFoodTiming = stringValue(result.food_timing);
  const writtenDays = stringValue(result.days);
  const instructionText = originalLine ?? [writtenFrequency, writtenFoodTiming, writtenDays].filter(Boolean).join(" ");
  const instruction = normalise(instructionText);

  const frequencyScore = confidence(annotations, "frequency") ?? confidence(annotations, "original_line");
  const frequencyValue = writtenFrequency ?? frequencyFromLine(originalLine);
  const frequencyState = instruction.check && frequencyValue ? "check" : field(frequencyValue, frequencyScore).state;
  const derivedScore = frequencyScore;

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
      state: frequencyValue === null ? "missing" : frequencyState,
    },
    timesPerDay: {
      value: instruction.timesPerDay,
      state: instruction.check && frequencyValue ? "check" : field(instruction.timesPerDay, derivedScore).state,
    },
    boxes: {
      value: instruction.boxes,
      state: instruction.check && frequencyValue ? "check" : field(instruction.boxes, derivedScore).state,
    },
    whenNeeded: {
      value: instruction.whenNeeded || instruction.timesPerDay !== null ? instruction.whenNeeded : null,
      state: instruction.check && frequencyValue ? "check" : field(
        instruction.whenNeeded || instruction.timesPerDay !== null ? instruction.whenNeeded : null,
        derivedScore,
      ).state,
    },
    foodTiming: field(food, foodScore),
    days: {
      value: daysValue,
      state: rawDaysUnparsed ? "check" : field(daysValue, daysScore).state,
    },
    otherInstructions: fieldFromText(result.other_instructions, confidence(annotations, "other_instructions")),
    originalLine: fieldFromText(originalLine, confidence(annotations, "original_line")),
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
