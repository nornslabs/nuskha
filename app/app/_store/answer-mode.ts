"use client";

import { updatePrefs, usePrefsSnapshot } from "./prefs";

/** "text" never plays by itself (R3.14). */
export const ANSWER_MODES = ["voice", "text"] as const;
export type AnswerMode = (typeof ANSWER_MODES)[number];

export const saveAnswerMode = (answerMode: AnswerMode) => updatePrefs({ answerMode });
export const useAnswerMode = (): AnswerMode => usePrefsSnapshot().prefs.answerMode;
