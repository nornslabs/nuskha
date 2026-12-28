import { TEXT } from "./index";
import { bn } from "./locales/bn";
import { gu } from "./locales/gu";
import { hi } from "./locales/hi";
import { kn } from "./locales/kn";
import { ml } from "./locales/ml";
import { mr } from "./locales/mr";
import { od } from "./locales/od";
import { pa } from "./locales/pa";
import { ta } from "./locales/ta";
import { te } from "./locales/te";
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

export const UI_TEXT_BY_LANGUAGE: Readonly<Record<string, AppText>> = {
  "en-IN": EN_TEXT,
  "hi-IN": mergeText(EN_TEXT, hi),
  "bn-IN": mergeText(EN_TEXT, bn),
  "mr-IN": mergeText(EN_TEXT, mr),
  "ta-IN": mergeText(EN_TEXT, ta),
  "te-IN": mergeText(EN_TEXT, te),
  "kn-IN": mergeText(EN_TEXT, kn),
  "gu-IN": mergeText(EN_TEXT, gu),
  "pa-IN": mergeText(EN_TEXT, pa),
  "ml-IN": mergeText(EN_TEXT, ml),
  "od-IN": mergeText(EN_TEXT, od),
};

/**
 * Returns the UI strings for any of the 11 supported Indian languages,
 * with automatic English fallback for any unspecified key or unknown code.
 */
export function getText(language?: string | null): AppText {
  if (!language) return EN_TEXT;
  return UI_TEXT_BY_LANGUAGE[language] ?? EN_TEXT;
}
