// The two parts of a label that are read, and nothing else of it. The dosage, dosage
// table and overdose fields are never picked up, so no model can be sent them (R12.15).
import { z } from "zod";
import { isCommand } from "@/lib/readable";
import { ingredientsIn } from "./names";
import { sentencesOf } from "./phrases";

const MAX_USES_CHARACTERS = 4_000;
const MAX_EFFECTS_CHARACTERS = 6_000;

const section = z.array(z.string()).optional();
const labelSchema = z.object({
  id: z.string().min(1).max(100),
  openfda: z.object({ generic_name: z.array(z.string()).min(1), substance_name: z.array(z.string()).optional() }),
  indications_and_usage: section,
  adverse_reactions: section,
});

export type Label = { id: string; uses: string; sideEffects: string };

/** Without the sentences that are addressed to a model. */
const readableText = (text: string[] = [], limit: number) =>
  sentencesOf(text.join(" ").slice(0, limit)).filter((sentence) => !isCommand(sentence)).join(" ");

/** The label, if it is for exactly these ingredients: not one of them, and not one more (R12.17). */
export function readLabel(raw: unknown, ingredients: readonly string[]): Label | null {
  const parsed = labelSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { id, openfda, indications_and_usage, adverse_reactions } = parsed.data;
  const { generic_name: names, substance_name: substances } = openfda;
  const isWhole = names.every((name) => ingredientsIn(name)?.join("+") === ingredients.join("+")) &&
    (!substances || substances.length === ingredients.length);
  const uses = readableText(indications_and_usage, MAX_USES_CHARACTERS);
  return isWhole && uses ? { id, uses, sideEffects: readableText(adverse_reactions, MAX_EFFECTS_CHARACTERS) } : null;
}
