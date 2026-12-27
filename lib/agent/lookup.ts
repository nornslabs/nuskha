// The lookup tool, and a record of what it found this turn, which is all that a
// general part may rest on (R12.20).
import "server-only";
import { z } from "zod";
import { errorCode } from "@/lib/errors";
import type { AskProgress } from "@/lib/answer/progress";
import { lookUpMedicine, type InfoSource, type Lookup } from "@/lib/medicine-info/lookup";
import { ingredientsOnPaper, spokenName } from "@/lib/medicine-info/on-paper";
import { sayInfo } from "@/lib/medicine-info/say";
import type { Language, Medicine } from "@/lib/records";
import { topicsAsked } from "./questions";
import type { AgentTool } from "./tools";

/** For every lookup of the turn together: the labels, their reader and the translation. */
const LOOKUP_BUDGET_MS = 6_000;
/** What the model needs after them to choose its reply, within the turn's own limit. */
const REPLY_RESERVE_MS = 5_000;
/** In one turn. Any more are said to be unavailable, and are not left out in silence. */
const MAX_LOOKUPS = 5;
const MAX_ASKED = 25;

/** What the app may say of one medicine, already in its own words. */
export type LookedUp = { index: number } & (
  | { status: "found"; text: string; source: InfoSource }
  | { status: "not_found" | "unavailable" }
);

type Outcome = { said: LookedUp; told: Lookup };
type Asked = { question: string; medicines: Medicine[]; language: Language };

const without = (index: number, status: "not_found" | "unavailable"): Outcome => ({ said: { index, status }, told: { status } });

function withinBudget(work: Promise<Outcome>, late: Outcome, endsAt: number): Promise<Outcome> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // What comes after it is not used now, but is still kept for the next question.
  const timeUp = new Promise<Outcome>((resolve) => {
    timer = setTimeout(() => resolve(late), Math.max(0, endsAt - Date.now()));
  });
  return Promise.race([work, timeUp]).finally(() => clearTimeout(timer));
}

/** What the labels say of it, and that in the patient's language. */
async function findAndSay({ question, medicines, language }: Asked, index: number): Promise<Outcome> {
  const name = spokenName(medicines[index]);
  const ingredients = ingredientsOnPaper(medicines[index]);
  if (!name || !ingredients) return without(index, "not_found");
  const told = await lookUpMedicine(ingredients);
  if (told.status !== "found") return without(index, told.status);
  const text = await sayInfo(name, told.info, topicsAsked(question), language);
  return text ? { said: { index, status: "found", text, source: told.source }, told } : without(index, "not_found");
}

function outcomeOf(asked: Asked, index: number, endsAt: number): Promise<Outcome> {
  const work = findAndSay(asked, index).catch((error: unknown) => {
    console.error(`agent: lookup could not be said (${errorCode(error)})`);
    return without(index, "unavailable");
  });
  return withinBudget(work, without(index, "unavailable"), endsAt);
}

const inputSchema = z.strictObject({ medicineIndexes: z.array(z.number().int().nonnegative()).min(1).max(MAX_ASKED) });

/**
 * The tool for these medicines, which come from the saved prescription and not from
 * the model. The whole turn has to be over by `deadline`, a time in milliseconds.
 */
export function lookupTool(asked: Asked, onProgress: (progress: AskProgress) => void, deadline: number) {
  const done = new Map<number, Outcome>();
  let endsAt: number | null = null;

  async function lookUpAll(indexes: number[]): Promise<void> {
    endsAt ??= Math.min(Date.now() + LOOKUP_BUDGET_MS, deadline - REPLY_RESERVE_MS);
    const until = endsAt;
    const allowed = Math.max(0, MAX_LOOKUPS - done.size);
    onProgress("looking_up");
    const outcomes = await Promise.all(indexes.map((index, at) =>
      at < allowed ? outcomeOf(asked, index, until) : without(index, "unavailable")));
    outcomes.forEach((outcome) => done.set(outcome.said.index, outcome));
    onProgress("checking");
  }

  const tool: AgentTool = {
    name: "lookup_medicine",
    description: "Looks up what medicines on the prescription are commonly used for, and their side effects. Knows nothing about food, drink, doses or other medicines.",
    input: inputSchema,
    async run({ medicineIndexes }: z.infer<typeof inputSchema>) {
      const indexes = [...new Set(medicineIndexes)];
      const waiting = indexes.filter((index) => asked.medicines[index] && !done.has(index));
      if (waiting.length) await lookUpAll(waiting);
      return indexes.map((index) => {
        const told = done.get(index)?.told;
        if (!told) return { medicineIndex: index, status: "not_on_the_prescription" };
        return { medicineIndex: index, status: told.status, ...(told.status === "found" ? told.info : {}) };
      });
    },
  };
  return { tool, lookedUp: (): LookedUp[] => [...done.values()].map(({ said }) => said) };
}
