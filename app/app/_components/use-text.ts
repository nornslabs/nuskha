"use client";

import { getText, type AppText } from "@/lib/text/locale";
import { useSavedLanguage } from "../_store/language";

/** Returns the UI strings in the patient's chosen language (EN, HI, TA; fallback EN). */
export function useText(): AppText {
  const language = useSavedLanguage();
  return getText(language);
}
