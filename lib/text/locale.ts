import { TEXT } from "./index";
import { hi } from "./locales/hi";
import { ta } from "./locales/ta";
import type { AppText, DeepPartial } from "./locales/types";

export type { AppText } from "./locales/types";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mergeRecords(base: unknown, override: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return override === undefined ? base : override;
  }
  const result: Record<string, unknown> = { ...base };
  for (const key of Object.keys(override)) {
    const next = override[key];
    if (next === undefined) continue;
    result[key] = isPlainObject(base[key]) && isPlainObject(next) ? mergeRecords(base[key], next) : next;
  }
  return result;
}

function mergeText(base: AppText, override: DeepPartial<AppText>): AppText {
  return mergeRecords(base, override) as AppText;
}

const EN_TEXT: AppText = TEXT;
const HI_TEXT: AppText = mergeText(EN_TEXT, hi);
const TA_TEXT: AppText = mergeText(EN_TEXT, ta);

export const UI_TEXT_BY_LANGUAGE: Readonly<Record<string, AppText>> = {
  "en-IN": EN_TEXT,
  "hi-IN": HI_TEXT,
  "ta-IN": TA_TEXT,
};

/**
 * Returns the UI strings for the given language code (`en-IN`, `hi-IN`, `ta-IN`).
 * All other languages safely fall back to English while explanations/audio stay localized.
 */
export function getText(language?: string | null): AppText {
  if (!language) return EN_TEXT;
  return UI_TEXT_BY_LANGUAGE[language] ?? EN_TEXT;
}
