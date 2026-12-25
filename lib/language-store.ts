import type { Language } from "@/lib/records";

export type LanguageOption = {
  code: Language;
  english: string;
  native: string;
};

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: "en-IN", english: "English", native: "English" },
  { code: "hi-IN", english: "Hindi", native: "हिन्दी" },
  { code: "bn-IN", english: "Bengali", native: "বাংলা" },
  { code: "mr-IN", english: "Marathi", native: "मराठी" },
  { code: "ta-IN", english: "Tamil", native: "தமிழ்" },
  { code: "te-IN", english: "Telugu", native: "తెలుగు" },
  { code: "kn-IN", english: "Kannada", native: "ಕನ್ನಡ" },
  { code: "gu-IN", english: "Gujarati", native: "ગુજરાતી" },
  { code: "pa-IN", english: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "ml-IN", english: "Malayalam", native: "മലയാളം" },
  { code: "od-IN", english: "Odia", native: "ଓଡ଼ିଆ" },
];

const LANGUAGE_KEY = "nuskha:language:v1";
const VALID_CODES = new Set<string>(LANGUAGE_OPTIONS.map((option) => option.code));

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function hasChosenLanguage(storage?: Storage): boolean {
  const store = getStorage(storage);
  if (!store) return false;
  const raw = store.getItem(LANGUAGE_KEY);
  return Boolean(raw && VALID_CODES.has(raw));
}

export function getSavedLanguage(storage?: Storage): Language {
  const store = getStorage(storage);
  if (!store) return "en-IN";
  const raw = store.getItem(LANGUAGE_KEY);
  return raw && VALID_CODES.has(raw) ? (raw as Language) : "en-IN";
}

export function saveLanguage(language: Language, storage?: Storage): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    store.setItem(LANGUAGE_KEY, language);
  } catch {
    // Ignore storage quota errors.
  }
}
