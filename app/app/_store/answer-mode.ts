"use client";

import { persisted } from "./persisted";

/** "text" never plays by itself (R3.14). */
export const ANSWER_MODES = ["voice", "text"] as const;
export type AnswerMode = (typeof ANSWER_MODES)[number];

const store = persisted(ANSWER_MODES, {
  onSave(answerMode) {
    if (typeof window === "undefined") return;
    void fetch("/api/prefs", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answerMode }),
    }).catch(() => {});
  },
});

export const saveAnswerMode = store.save;
export const hydrateAnswerMode = store.hydrate;
export const useAnswerMode = (): AnswerMode => store.useStored() ?? "voice";
