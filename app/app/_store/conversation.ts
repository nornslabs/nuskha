"use client";

// The questions and answers about each prescription. Kept while the app is open,
// so that moving between screens does not lose them; never saved to the phone.
import { useSyncExternalStore } from "react";
import type { MemorySuggestion } from "@/lib/agent/memory";
import type { AskProgress } from "@/lib/answer/progress";
import type { AnswerKind, AnswerPart, Language, OfferedAction, PaperLine } from "@/lib/records";
import type { ScanTurnRecord } from "@/lib/services/types";
import { TEXT } from "@/lib/text";
import type { Clip } from "../_audio/use-clip-player";
import { keepDraft } from "./draft";

export type TurnBadge = {
  text: string;
  tone: "neutral" | "warning";
};

export type Reply = {
  turnId?: string;
  text: string;
  language: Language;
  sources: readonly PaperLine[];
  grounded?: boolean;
  kind?: AnswerKind;
  /** The answer in labelled parts. None in what V1 saved. */
  parts?: readonly AnswerPart[];
  /** Action button offered by the agent for the patient to tap. */
  offeredAction?: OfferedAction;
  /** Fact suggested by the agent for the patient to Save or Not now. */
  memorySuggestion?: MemorySuggestion;
  /** Optional photo preview (client-only, e.g. a medicine strip check). */
  imageUrl?: string | null;
  imageAlt?: string;
  /** Optional status pill above an assistant turn (e.g. strip-check match result). */
  badge?: TurnBadge;
  /** Client-only marker so strip-check turns stay in sessionStorage. */
  isStripCheck?: boolean;
  /** Null when speech is unavailable. */
  load: Clip["load"] | null;
};

export type Turn = Reply & { id: number; from: "patient" | "nuskha" };

type Conversation = {
  turns: readonly Turn[];
  pending: boolean;
  /** What the server says it is doing about the pending question, once it says. */
  progress: AskProgress | null;
  error: string | null;
  /** A new answer that no screen has spoken or passed over yet. */
  unheard: number | null;
};

const listeners = new Set<() => void>();
let conversations: ReadonlyMap<string, Conversation> = new Map();
const hydratedKeys = new Set<string>();
const sessionLoadedKeys = new Set<string>();

const SESSION_PREFIX = "nuskha.session-turns.v1:";

type StoredSessionTurn = {
  turnId?: string;
  from: "patient" | "nuskha";
  text: string;
  language: Language;
  grounded?: boolean;
  imageUrl?: string | null;
  imageAlt?: string;
  badge?: TurnBadge;
};

function readSessionStripTurns(key: string): Turn[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_PREFIX}${key}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is StoredSessionTurn => {
        return (
          typeof item === "object" &&
          item !== null &&
          (item.from === "patient" || item.from === "nuskha") &&
          typeof item.text === "string" &&
          typeof item.language === "string"
        );
      })
      .map((item, idx) => ({
        id: idx + 1,
        ...(typeof item.turnId === "string" ? { turnId: item.turnId } : {}),
        from: item.from,
        text: item.text,
        language: item.language,
        grounded: item.grounded,
        imageUrl: typeof item.imageUrl === "string" && !item.imageUrl.startsWith("blob:") ? item.imageUrl : null,
        imageAlt: item.imageAlt,
        badge: item.badge,
        isStripCheck: true,
        sources: [],
        load: null,
      }));
  } catch {
    return [];
  }
}

function writeSessionStripTurns(key: string, turns: readonly Turn[]) {
  if (typeof window === "undefined") return;
  try {
    const stripTurns: StoredSessionTurn[] = turns
      .filter((t) => t.isStripCheck)
      .map((t) => ({
        ...(t.turnId ? { turnId: t.turnId } : {}),
        from: t.from,
        text: t.text,
        language: t.language,
        grounded: t.grounded,
        imageUrl: t.imageUrl && !t.imageUrl.startsWith("blob:") ? t.imageUrl : null,
        imageAlt: t.imageAlt,
        badge: t.badge,
      }));
    if (stripTurns.length === 0) {
      window.sessionStorage.removeItem(`${SESSION_PREFIX}${key}`);
    } else {
      window.sessionStorage.setItem(`${SESSION_PREFIX}${key}`, JSON.stringify(stripTurns));
    }
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

function removeSessionStripTurns(key?: string) {
  if (typeof window === "undefined") return;
  try {
    const store = window.sessionStorage;
    if (key !== undefined) {
      store.removeItem(`${SESSION_PREFIX}${key}`);
      return;
    }
    for (let i = store.length - 1; i >= 0; i -= 1) {
      const k = store.key(i);
      if (k?.startsWith(SESSION_PREFIX)) store.removeItem(k);
    }
  } catch {
    // Ignore storage errors.
  }
}

function renumberTurns(turns: readonly Turn[]): Turn[] {
  return turns.map((turn, index) => ({ ...turn, id: index + 1 }));
}

const blank = (turns: readonly Turn[]): Conversation => ({ turns, pending: false, progress: null, error: null, unheard: null });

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
  answer: (onProgress: (progress: AskProgress) => void) => Promise<Reply>;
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
      progress: null,
      error: null,
    }),
    seed,
  );
  try {
    const reply = await answer((progress) => {
      if (conversations.has(key)) update(key, () => ({ progress }));
    });
    // Deleted while it was on its way.
    if (!conversations.has(key)) return;
    update(key, (old) => {
      const turns = withTurn(old.turns, { ...reply, from: "nuskha" });
      // With no conversation on screen, a late answer stays silent.
      const unheard = reply.load && listeners.size > 0 ? turns.length : null;
      return { turns, pending: false, progress: null, unheard, error: reply.load ? null : TEXT.chat.noSpeech };
    });
  } catch (error) {
    if (!conversations.has(key)) return;
    // The connection went while it was on its way: back in the box, to send again (R8.17).
    if (!navigator.onLine) keepDraft(key, question);
    const missing = error instanceof Error && error.message === "not_found";
    update(key, () => ({ pending: false, progress: null, error: missing ? TEXT.chat.addFirst : TEXT.chat.failed }));
  }
}

type StripCheckTurnInput = {
  key: string;
  seed?: readonly Turn[];
  language: Language;
  questionText: string;
  imageUrl: string;
  thumbnail?: Promise<string | null>;
  imageAlt?: string;
  check: () => Promise<Reply>;
};

/** Adds the uploaded strip photo to the conversation at once, then appends the result. */
export async function sendStripCheck({
  key,
  seed = [],
  language,
  questionText,
  imageUrl,
  thumbnail,
  imageAlt,
  check,
}: StripCheckTurnInput) {
  if (conversations.get(key)?.pending) return;
  let storedImageUrl: string | null = imageUrl.startsWith("blob:") ? null : imageUrl;
  const thumbPromise = thumbnail?.catch(() => null) ?? Promise.resolve(storedImageUrl);
  update(
    key,
    (old) => {
      const turns = withTurn(old.turns, {
        from: "patient",
        text: questionText,
        language,
        imageUrl,
        imageAlt,
        isStripCheck: true,
        sources: [],
        load: null,
      });
      writeSessionStripTurns(key, turns);
      return { turns, pending: true, error: null };
    },
    seed,
  );
  void thumbPromise.then((dataUrl) => {
    if (!dataUrl || !conversations.has(key)) return;
    storedImageUrl = dataUrl;
    update(key, (old) => {
      const turns = old.turns.map((turn) =>
        turn.imageUrl === imageUrl && turn.isStripCheck ? { ...turn, imageUrl: dataUrl } : turn,
      );
      writeSessionStripTurns(key, turns);
      return { turns };
    });
  });
  try {
    const reply = await check();
    if (!conversations.has(key)) return;
    const resolvedThumb = await thumbPromise;
    update(key, (old) => {
      const baseTurns = old.turns.map((turn) => {
        if (!turn.isStripCheck) return turn;
        const withThumb =
          resolvedThumb && !storedImageUrl && turn.imageUrl === imageUrl
            ? { ...turn, imageUrl: resolvedThumb }
            : turn;
        // Tag the matching pending patient turn with the DB turnId for refresh dedupe/enrichment.
        if (reply.turnId && withThumb.from === "patient" && !withThumb.turnId && withThumb.text === questionText) {
          return { ...withThumb, turnId: reply.turnId };
        }
        return withThumb;
      });
      const turns = withTurn(baseTurns, { ...reply, isStripCheck: true, from: "nuskha" });
      writeSessionStripTurns(key, turns);
      const unheard = reply.load && listeners.size > 0 ? turns.length : null;
      return { turns, pending: false, unheard, error: null };
    });
  } catch {
    if (!conversations.has(key)) return;
    update(key, () => ({ pending: false, error: TEXT.medicines.stripCheck.failed }));
  }
}

function revokeTurnImages(conv: Conversation | undefined) {
  if (!conv || typeof URL === "undefined" || typeof URL.revokeObjectURL !== "function") return;
  for (const turn of conv.turns) {
    if (turn.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(turn.imageUrl);
  }
}

/** Drops what was asked about one deleted prescription, or about all of them. */
export function forgetConversations(key?: string) {
  if (key === undefined) {
    for (const conv of conversations.values()) revokeTurnImages(conv);
    hydratedKeys.clear();
    sessionLoadedKeys.clear();
  } else {
    revokeTurnImages(conversations.get(key));
    hydratedKeys.delete(key);
    sessionLoadedKeys.delete(key);
  }
  removeSessionStripTurns(key);
  const kept = key === undefined ? [] : [...conversations].filter(([other]) => other !== key);
  conversations = new Map(kept);
  listeners.forEach((listener) => listener());
}

export const answerHeard = (key: string) => update(key, () => ({ unheard: null }));

/** Returns stored strip-check turns (with local thumbnail images) for any scan. */
export const readStripTurns = (key: string): Turn[] => readSessionStripTurns(key);

export const isHydrated = (key: string) => hydratedKeys.has(key);

function turnMatches(a: Turn, b: Turn): boolean {
  if (a.from !== b.from) return false;
  if (a.turnId && b.turnId) return a.turnId === b.turnId;
  return a.text === b.text;
}

/** Restores any client-only strip-check turns saved in sessionStorage. */
export function loadSessionTurns(key: string) {
  if (sessionLoadedKeys.has(key)) return;
  sessionLoadedKeys.add(key);
  const saved = readSessionStripTurns(key);
  if (saved.length === 0) return;
  update(key, (old) => {
    const used = new Set<number>();
    const enriched = old.turns.map((turn) => {
      const matchIndex = saved.findIndex((s, i) => !used.has(i) && turnMatches(turn, s));
      if (matchIndex === -1) return turn;
      used.add(matchIndex);
      const local = saved[matchIndex];
      return {
        ...turn,
        imageUrl: turn.imageUrl ?? local.imageUrl ?? null,
        imageAlt: turn.imageAlt ?? local.imageAlt,
        badge: turn.badge ?? local.badge,
        isStripCheck: true,
      };
    });
    const extra = saved.filter((_, i) => !used.has(i));
    if (extra.length === 0 && enriched.every((t, i) => t === old.turns[i])) return {};
    return { turns: renumberTurns([...enriched, ...extra]) };
  });
}

function audioFromUrl(url: string): Clip["load"] {
  return async () => {
    const response = await fetch(url);
    return response.blob();
  };
}

export function turnsFromRecords(records: readonly ScanTurnRecord[], language: Language): Turn[] {
  const dbTurns: Turn[] = [];
  for (const record of records) {
    dbTurns.push({
      id: dbTurns.length + 1,
      turnId: record.id,
      from: "patient",
      text: record.questionText,
      language,
      sources: [],
      load: null,
    });
    dbTurns.push({
      id: dbTurns.length + 1,
      turnId: record.id,
      from: "nuskha",
      text: record.answerText,
      language,
      grounded: record.grounded,
      kind: record.kind,
      parts: record.parts ?? [],
      sources: [],
      load: record.answerAudioUrl ? audioFromUrl(record.answerAudioUrl) : null,
    });
  }
  return dbTurns;
}

/**
 * Hydrates persisted scan_turns into the conversation store, merging safely
 * with any live or sessionStorage strip-check turns (preserving thumbnails and badges).
 */
export function hydrateTurns(
  key: string,
  records: readonly ScanTurnRecord[],
  language: Language,
  options?: { force?: boolean },
) {
  if (!options?.force && hydratedKeys.has(key)) return;
  hydratedKeys.add(key);
  if (records.length === 0) return;
  const dbTurns = turnsFromRecords(records, language);
  update(key, (old) => {
    if (old.turns.length === 0) {
      return { turns: dbTurns, pending: false, error: null, unheard: null };
    }
    const used = new Set<number>();
    const enrichedDb = dbTurns.map((dbTurn) => {
      const matchIndex = old.turns.findIndex((t, i) => !used.has(i) && turnMatches(dbTurn, t));
      if (matchIndex === -1) return dbTurn;
      used.add(matchIndex);
      const local = old.turns[matchIndex];
      return {
        ...dbTurn,
        imageUrl: local.imageUrl ?? null,
        imageAlt: local.imageAlt,
        badge: local.badge,
        isStripCheck: local.isStripCheck,
      };
    });
    const extraLive = old.turns.filter((_, i) => !used.has(i));
    return { turns: renumberTurns([...enrichedDb, ...extraLive]) };
  });
}

export const clearError = (key: string) => {
  if (conversations.get(key)?.error) update(key, () => ({ error: null }));
};

export function useStoredConversation(key: string, seed: readonly Turn[]): Conversation {
  const stored = useSyncExternalStore(subscribe, () => conversations.get(key), () => undefined);
  return stored ?? blank(seed);
}
