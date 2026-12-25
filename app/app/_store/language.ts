"use client";

import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { persisted } from "./persisted";

const store = persisted(
  "nuskha.language.v1",
  Object.keys(TEXT.app.languages) as Language[],
  "nuskha:language:v1",
);

export const saveLanguage = store.save;

/** For reading outside rendering, such as when a request is made. */
export const savedLanguage = (): Language => store.read() ?? "en-IN";

/** The chosen language: null before the first choice, undefined until the phone has been asked. */
export const useSavedLanguage = store.useStored;
