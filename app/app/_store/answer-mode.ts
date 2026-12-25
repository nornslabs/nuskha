"use client";

import { persisted } from "./persisted";

/** "text" never plays by itself (R3.14). */
export const ANSWER_MODES = ["voice", "text"] as const;
export type AnswerMode = (typeof ANSWER_MODES)[number];

const store = persisted("nuskha.answer-mode.v1", ANSWER_MODES);

export const saveAnswerMode = store.save;
export const useAnswerMode = (): AnswerMode => store.useStored() ?? "voice";
