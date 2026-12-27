// The lookup tool, and a record of what it found this turn, which is all that a
// general part may rest on (R12.20).
import "server-only";
import { z } from "zod";
import { errorCode } from "@/lib/errors";
import type { AskProgress } from "@/lib/answer/progress";
import { ingredientsIn, isTakenByMouth, withoutStrength } from "@/lib/medicine-info/names";
import { lookUpMedicine, type Lookup } from "@/lib/medicine-info/lookup";
import { sayInfo } from "@/lib/medicine-info/say";
import { certainMedicine } from "@/lib/readable";
import type { Field, Language, Medicine } from "@/lib/records";
import { topicsAsked } from "./questions";
import type { AgentTool } from "./tools";

/** For the label, its reader and the translation. The rest of the 12 seconds is the agent's own. */
const LOOKUP_BUDGET_MS = 6_000;

/** What the app may say of one medicine, already in its own words. */
export type LookedUp = { index: number; name: string } & (
  | { status: "found"; text: string }
  | { status: "not_found" | "unavailable" }
);

type Outcome = { said: LookedUp; told: Lookup };
type Asked = { question: string; medicines: Medicine[]; language: Language };

const certain = ({ value, state }: Field<string>) => (state === "ok" ? value?.trim() || null : null);

/** The generic name on the paper, or else the name as written. Never the second if the first is there but not found. */
function namesOf(saved: Medicine): { spoken: string; lookedUp: string } | null {
  const medicine = certainMedicine(saved);
  const [name, generic] = [certain(medicine.name), certain(medicine.genericName)];
  const lookedUp = generic ?? name;
  return lookedUp ? { spoken: withoutStrength(name ?? lookedUp), lookedUp } : null;
}

function withinBudget(work: Promise<Outcome>, late: Outcome): Promise<Outcome> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // What comes after it is not used now, but is still kept for the next question.
  const timeUp = new Promise<Outcome>((resolve) => {
    timer = setTimeout(() => resolve(late), LOOKUP_BUDGET_MS);
  });
  return Promise.race([work, timeUp]).finally(() => clearTimeout(timer));
}

async function lookUp({ question, medicines, language }: Asked, index: number): Promise<Outcome> {
  const names = namesOf(medicines[index]);
  const about = { index, name: names?.spoken ?? "" };
  const without = (status: "not_found" | "unavailable"): Outcome => ({ said: { ...about, status }, told: { status } });
  const ingredients = names && isTakenByMouth(medicines[index].form.value) ? ingredientsIn(names.lookedUp) : null;
  if (!names || !ingredients) return without("not_found");

  const look = async (): Promise<Outcome> => {
    const told = await lookUpMedicine(ingredients);
    if (told.status !== "found") return without(told.status);
    const text = await sayInfo(names.spoken, told.info, topicsAsked(question), language);
    return text ? { said: { ...about, status: "found", text }, told } : without("not_found");
  };
  const work = look().catch((error: unknown) => {
    console.error(`agent: lookup could not be said (${errorCode(error)})`);
    return without("unavailable");
  });
  return withinBudget(work, without("unavailable"));
}

const inputSchema = z.strictObject({ medicineIndex: z.number().int().nonnegative() });

/** The tool for these medicines, which come from the saved prescription and not from the model. */
export function lookupTool(asked: Asked, onProgress: (progress: AskProgress) => void) {
  const done = new Map<number, Outcome>();

  const tool: AgentTool = {
    name: "lookup_medicine",
    description: "Looks up what one medicine on the prescription is commonly used for, and its side effects. Knows nothing about food, drink, doses or other medicines.",
    input: inputSchema,
    async run({ medicineIndex }: z.infer<typeof inputSchema>) {
      if (!asked.medicines[medicineIndex]) return { status: "not_on_the_prescription" };
      const before = done.get(medicineIndex);
      if (!before) onProgress("looking_up");
      const outcome = before ?? (await lookUp(asked, medicineIndex));
      if (!before) onProgress("checking");
      done.set(medicineIndex, outcome);
      const { told } = outcome;
      return told.status === "found" ? { status: told.status, ...told.info } : { status: told.status };
    },
  };
  return { tool, lookedUp: (): LookedUp[] => [...done.values()].map(({ said }) => said) };
}
