"use client";

import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { persisted } from "./persisted";

const store = persisted(Object.keys(TEXT.app.languages) as Language[], {
  onSave(language) {
    if (typeof window === "undefined") return;
    void fetch("/api/prefs", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ language }),
    }).catch(() => {});
  },
});

export const saveLanguage = store.save;
export const hydrateLanguage = store.hydrate;

/** For reading outside rendering, such as when a request is made. */
export const savedLanguage = (): Language => store.read() ?? "en-IN";

/** The chosen language: null before the first choice, undefined until hydrated. */
export const useSavedLanguage = store.useStored;
