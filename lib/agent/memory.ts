// Semantic & episodic memory helpers and tools (B1-B3, Step C, R12.27-R12.43).
import { z } from "zod";
import type { Medicine } from "@/lib/records";
import { getServices } from "@/lib/services";
import type { MemoryEpisodeRecord, MemoryFactKind, MemoryFactRecord } from "@/lib/services/types";
import type { AgentTool } from "./tools";

const MAX_OTHER_FACTS = 5;
const MAX_EPISODES = 3;
const EPISODE_IDLE_MS = 30 * 60 * 1_000;
const DOSE_PATTERN =
  /\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm?|tablets?|tabs?|capsules?|caps?|pills?|times?|hours?|hrs?|days?|weeks?)(?![a-z])/iu;

export type MemorySuggestion = {
  person: string;
  kind: MemoryFactKind;
  fact: string;
  replaceId?: string;
  replacesFact?: string;
  firstTimeExplanation: boolean;
};

export type MemoryState = {
  enabled: boolean;
  needsPerson: boolean;
  facts: MemoryFactRecord[];
  episodes: MemoryEpisodeRecord[];
  searched: Array<{ kind: "fact" | "episode"; text: string }>;
  suggestion: MemorySuggestion | null;
};

const wordsOf = (text: string): Set<string> =>
  new Set(text.toLowerCase().split(/[^a-z0-9\p{L}\p{M}]+/u).filter((w) => w.length > 2));

function medicineNamesOf(medicines: Medicine[]): string[] {
  return medicines
    .flatMap((m) => [
      m.name.state === "ok" ? m.name.value : null,
      m.genericName.state === "ok" ? m.genericName.value : null,
    ])
    .filter((v): v is string => Boolean(v?.trim()))
    .map((v) => v.trim().toLowerCase());
}

/** B3: All allergies for this person + up to 5 other facts scored by medicine match, shared words, then newest. */
export function selectTopFacts(
  facts: MemoryFactRecord[],
  question: string,
  medicines: Medicine[],
): MemoryFactRecord[] {
  const allergies = facts.filter((f) => f.kind === "allergy");
  const others = facts.filter((f) => f.kind !== "allergy");
  const medNames = medicineNamesOf(medicines);
  const qWords = wordsOf(question);

  const scored = others
    .map((fact) => {
      const lower = fact.fact.toLowerCase();
      const medScore = medNames.some((name) => lower.includes(name)) ? 100 : 0;
      const fWords = wordsOf(fact.fact);
      let shared = 0;
      for (const w of qWords) if (fWords.has(w)) shared += 1;
      return { fact, score: medScore + shared };
    })
    .sort((a, b) => b.score - a.score || b.fact.updatedAt.localeCompare(a.fact.updatedAt));

  return [...allergies, ...scored.slice(0, MAX_OTHER_FACTS).map((s) => s.fact)];
}

/** R12.42: Top 3 best-matching episodes for this person. */
export function selectTopEpisodes(
  episodes: MemoryEpisodeRecord[],
  question: string,
  medicines: Medicine[],
): MemoryEpisodeRecord[] {
  const medNames = medicineNamesOf(medicines);
  const qWords = wordsOf(question);

  return episodes
    .map((ep) => {
      const lower = ep.summary.toLowerCase();
      const epMeds = ep.medicines.map((m) => m.toLowerCase());
      const medScore = medNames.some((name) => lower.includes(name) || epMeds.includes(name)) ? 100 : 0;
      const eWords = wordsOf(ep.summary);
      let shared = 0;
      for (const w of qWords) if (eWords.has(w)) shared += 1;
      return { ep, score: medScore + shared };
    })
    .sort((a, b) => b.score - a.score || b.ep.happenedAt.localeCompare(a.ep.happenedAt))
    .slice(0, MAX_EPISODES)
    .map((s) => s.ep);
}

/** R12.34: Exact word match between an allergy fact and medicines on a prescription. */
export function exactAllergyMatch(fact: string, medicines: Medicine[]): string | null {
  const factWords = new Set(fact.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3));
  for (const med of medicines) {
    const candidates = [
      med.name.state === "ok" ? med.name.value : null,
      med.genericName.state === "ok" ? med.genericName.value : null,
    ].filter((v): v is string => Boolean(v?.trim()));
    for (const candidate of candidates) {
      const medWords = candidate.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
      if (medWords.some((w) => factWords.has(w))) return candidate.trim();
    }
  }
  return null;
}

/** Loads memory context for the current user and person when memory is enabled. */
export async function loadMemoryContext(input: {
  userId: string | null;
  person: string | null;
  question: string;
  medicines: Medicine[];
}): Promise<{ enabled: boolean; facts: MemoryFactRecord[]; episodes: MemoryEpisodeRecord[] }> {
  const { userId, person, question, medicines } = input;
  if (!userId) return { enabled: false, facts: [], episodes: [] };
  const database = getServices().database;
  const prefs = await database.getPrefs(userId);
  if (prefs?.memoryEnabled === false) return { enabled: false, facts: [], episodes: [] };
  if (!person?.trim()) return { enabled: true, facts: [], episodes: [] };

  const [allFacts, allEpisodes] = await Promise.all([
    database.listMemoryFacts(userId, person),
    database.listMemoryEpisodes(userId, person),
  ]);
  return {
    enabled: true,
    facts: selectTopFacts(allFacts, question, medicines),
    episodes: selectTopEpisodes(allEpisodes, question, medicines),
  };
}

/** Creates save_memory and search_memory tools for the agent loop. */
export function createMemoryTools(input: {
  userId: string | null;
  person: string | null;
  enabled: boolean;
  facts: MemoryFactRecord[];
  episodes: MemoryEpisodeRecord[];
}): { tools: AgentTool[]; state: MemoryState } {
  const state: MemoryState = {
    enabled: input.enabled,
    needsPerson: false,
    facts: input.facts,
    episodes: input.episodes,
    searched: [],
    suggestion: null,
  };

  const saveMemoryTool: AgentTool = {
    name: "save_memory",
    description:
      "Suggests a lasting fact the patient explicitly stated (allergy, condition, routine, preference, other) for them to Save or skip. Never saves doses or guessed conditions.",
    input: z.strictObject({
      kind: z.enum(["allergy", "condition", "routine", "preference", "other"]),
      fact: z.string().trim().min(1).max(300),
    }),
    async run({ kind, fact }: { kind: MemoryFactKind; fact: string }) {
      if (DOSE_PATTERN.test(fact)) {
        return { status: "rejected", reason: "doses_never_saved" };
      }
      if (!input.person?.trim()) {
        state.needsPerson = true;
        return { status: "needs_person" };
      }
      const contradicting = state.facts.find(
        (existing) => existing.kind === kind && existing.fact.toLowerCase() !== fact.toLowerCase(),
      );
      state.suggestion = {
        person: input.person.trim(),
        kind,
        fact,
        ...(contradicting ? { replaceId: contradicting.id, replacesFact: contradicting.fact } : {}),
        firstTimeExplanation: !input.enabled,
      };
      return {
        status: "suggested",
        person: input.person.trim(),
        kind,
        fact,
        replaces: contradicting?.fact ?? null,
        note: "Nothing has been saved yet. The patient must tap Save.",
      };
    },
  };

  const searchMemoryTool: AgentTool = {
    name: "search_memory",
    description: "Searches saved facts and past chat episodes for this same person.",
    input: z.strictObject({ query: z.string().trim().min(1).max(120) }),
    async run({ query }: { query: string }) {
      if (!input.enabled || !input.userId || !input.person?.trim()) {
        return { status: "unavailable", facts: [], episodes: [] };
      }
      const database = getServices().database;
      const [allFacts, allEpisodes] = await Promise.all([
        database.listMemoryFacts(input.userId, input.person),
        database.listMemoryEpisodes(input.userId, input.person),
      ]);
      const qWords = wordsOf(query);
      const matches = (text: string) => {
        const lower = text.toLowerCase();
        if (lower.includes(query.toLowerCase())) return true;
        for (const w of qWords) if (lower.includes(w)) return true;
        return false;
      };
      const matchedFacts = allFacts.filter((f) => matches(f.fact)).slice(0, 5);
      const matchedEpisodes = allEpisodes.filter((e) => matches(e.summary)).slice(0, 3);
      for (const f of matchedFacts) state.searched.push({ kind: "fact", text: f.fact });
      for (const e of matchedEpisodes) state.searched.push({ kind: "episode", text: e.summary });
      return {
        status: "ok",
        facts: matchedFacts.map((f) => ({ kind: f.kind, fact: f.fact })),
        episodes: matchedEpisodes.map((e) => ({ summary: e.summary, happenedAt: e.happenedAt })),
      };
    },
  };

  return { tools: [saveMemoryTool, searchMemoryTool], state };
}

/** R12.40: Turns finished chats (idle >= 30m) into one short episode each when memory is enabled. */
export async function summarizeFinishedChats(userId: string, now = new Date()): Promise<number> {
  const database = getServices().database;
  const prefs = await database.getPrefs(userId);
  if (prefs?.memoryEnabled === false) return 0;

  const conversations = await database.listConversations(userId);
  let created = 0;
  for (const conv of conversations) {
    const scans = await database.listConversationScans(conv.id);
    const readyScans = scans.filter((s) => s.userId === userId && s.status === "ready");
    const person = readyScans.find((s) => s.person)?.person ?? null;
    if (!person) continue;

    const turns = await database.listScanTurnsForScans(readyScans.map((s) => s.id));
    if (turns.length === 0) continue;

    const latest = turns[turns.length - 1];
    const idleMs = now.getTime() - new Date(latest.createdAt).getTime();
    if (idleMs < EPISODE_IDLE_MS) continue;

    const medicines = [...new Set(medicineNamesOf(readyScans.flatMap((s) => s.medicines)))];
    const questions = turns
      .map((t) => t.questionText.replace(DOSE_PATTERN, "").trim())
      .filter(Boolean)
      .slice(-3)
      .join("; ");
    const summary = `Asked about ${medicines.join(", ") || "prescription"}: ${questions}`.slice(0, 600);

    const saved = await database.saveMemoryEpisode({
      userId,
      conversationId: conv.id,
      person,
      summary,
      medicines,
      happenedAt: latest.createdAt,
    });
    if (saved) created += 1;
  }
  return created;
}
