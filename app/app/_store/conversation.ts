"use client";

// The questions and answers about each prescription. Kept while the app is open,
// so that moving between screens does not lose them; never saved to the phone.
import { useSyncExternalStore } from "react";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import type { Source } from "../_components/ask-api";
import type { Clip } from "../_audio/use-clip-player";
import { keepDraft } from "./draft";

export type Reply = {
  text: string;
  language: Language;
  sources: readonly Source[];
  grounded?: boolean;
  /** Null when speech is unavailable. */
  load: Clip["load"] | null;
};

export type Turn = Reply & { id: number; from: "patient" | "nuskha" };

type Conversation = {
  turns: readonly Turn[];
  pending: boolean;
  error: string | null;
  /** A new answer that no screen has spoken or passed over yet. */
  unheard: number | null;
};

const listeners = new Set<() => void>();
let conversations: ReadonlyMap<string, Conversation> = new Map();

const blank = (turns: readonly Turn[]): Conversation => ({ turns, pending: false, error: null, unheard: null });

function update(key: string, change: (old: Conversation) => Partial<Conversation>, seed: readonly Turn[] = []) {
  const old = conversations.get(key) ?? blank(seed);
  conversations = new Map(conversations).set(key, { ...old, ...change(old) });
  listeners.forEach((listener) => listener());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

const withTurn = (turns: readonly Turn[], turn: Omit<Turn, "id">): Turn[] => [
  ...turns,
  { ...turn, id: turns.length + 1 },
];

type Question = {
  key: string;
  /** The turns it starts with, such as a sample's. */
  seed: readonly Turn[];
  text: string;
  language: Language;
  answer: () => Promise<Reply>;
};

/** Adds the question at once and the answer when it arrives. */
export async function sendQuestion({ key, seed, text, language, answer }: Question) {
  const question = text.trim();
  if (!question || conversations.get(key)?.pending) return;
  update(
    key,
    (old) => ({
      turns: withTurn(old.turns, { from: "patient", text: question, language, sources: [], load: null }),
      pending: true,
      error: null,
    }),
    seed,
  );
  try {
    const reply = await answer();
    // Deleted while it was on its way.
    if (!conversations.has(key)) return;
    update(key, (old) => {
      const turns = withTurn(old.turns, { ...reply, from: "nuskha" });
      // With no conversation on screen, a late answer stays silent.
      const unheard = reply.load && listeners.size > 0 ? turns.length : null;
      return { turns, pending: false, unheard, error: reply.load ? null : TEXT.chat.noSpeech };
    });
  } catch (error) {
    if (!conversations.has(key)) return;
    // The connection went while it was on its way: back in the box, to send again (R8.17).
    if (!navigator.onLine) keepDraft(key, question);
    const missing = error instanceof Error && error.message === "not_found";
    update(key, () => ({ pending: false, error: missing ? TEXT.chat.addFirst : TEXT.chat.failed }));
  }
}

/** Drops what was asked about one deleted prescription, or about all of them. */
export function forgetConversations(key?: string) {
  const kept = key === undefined ? [] : [...conversations].filter(([other]) => other !== key);
  conversations = new Map(kept);
  listeners.forEach((listener) => listener());
}

export const answerHeard = (key: string) => update(key, () => ({ unheard: null }));

export const clearError = (key: string) => {
  if (conversations.get(key)?.error) update(key, () => ({ error: null }));
};

export function useStoredConversation(key: string, seed: readonly Turn[]): Conversation {
  const stored = useSyncExternalStore(subscribe, () => conversations.get(key), () => undefined);
  return stored ?? blank(seed);
}
