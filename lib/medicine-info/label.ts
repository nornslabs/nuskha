// The two parts of a label that are read, and nothing else of it. The dosage, dosage
// table and overdose fields are never picked up, so no model can be sent them (R12.15).
import { z } from "zod";
import { isCommand } from "@/lib/readable";
import { isSameMedicine } from "./names";
import { sentencesOf, sideEffectsStated, usesNamed, usesStated } from "./statements";

const MAX_USES_CHARACTERS = 4_000;
const MAX_EFFECTS_CHARACTERS = 6_000;
const ON_PRESCRIPTION = "HUMAN PRESCRIPTION DRUG";

const section = z.array(z.string()).optional();
const labelSchema = z.object({
  id: z.string().min(1).max(100),
  openfda: z.object({
    generic_name: z.array(z.string()).min(1),
    substance_name: z.array(z.string()).optional(),
    product_type: z.array(z.string()).optional(),
  }),
  indications_and_usage: section,
  adverse_reactions: section,
});

export type Label = { id: string; isOnPrescription: boolean; uses: string; sideEffects: string };

/** Without the sentences that are addressed to a model. */
const readableText = (text: string[] = [], limit: number) =>
  sentencesOf(text.join(" ").slice(0, limit)).filter((sentence) => !isCommand(sentence)).join(" ");

/** The label, if it is for exactly these ingredients: not one of them, and not one more (R12.17). */
function readLabel(raw: unknown, ingredients: readonly string[]): Label | null {
  const parsed = labelSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { id, openfda, indications_and_usage, adverse_reactions } = parsed.data;
  const { generic_name: names, substance_name: substances, product_type: types } = openfda;
  const isWhole = isSameMedicine(ingredients, names, substances ?? []) &&
    (!substances || substances.length === ingredients.length);
  const uses = readableText(indications_and_usage, MAX_USES_CHARACTERS);
  if (!isWhole || !uses) return null;
  return {
    id, uses, sideEffects: readableText(adverse_reactions, MAX_EFFECTS_CHARACTERS),
    isOnPrescription: Boolean(types?.includes(ON_PRESCRIPTION)),
  };
}

/** Those for the medicine as doctors prescribe it, or all when it is only sold over the counter. */
export function readLabels(raw: readonly unknown[], ingredients: readonly string[]): Label[] {
  const labels = raw.map((one) => readLabel(one, ingredients)).filter((one) => one !== null);
  const prescribed = labels.filter(({ isOnPrescription }) => isOnPrescription);
  return prescribed.length ? prescribed : labels;
}

/** In all of them, and stated by most: one label can put it in words the app does not know. */
function agreed(labels: readonly Label[], stated: (label: Label) => string[], named: (label: Label) => string[]): string[] {
  const statements = labels.map(stated);
  const mentions = labels.map(named);
  return [...new Set(statements.flat())].filter((term) =>
    statements.filter((terms) => terms.includes(term)).length * 2 > labels.length &&
    mentions.every((terms, at) => terms.includes(term) || statements[at].includes(term)));
}

export type Agreed = { uses: string[]; sideEffects: string[] };

/** What the labels say alike, in plain names. Medicines of one name can be for different things (finasteride). */
export function agreedStatements(labels: readonly Label[]): Agreed {
  const withEffects = labels.filter(({ sideEffects }) => sideEffects);
  const effects = ({ sideEffects }: Label) => sideEffectsStated(sideEffects);
  return {
    uses: agreed(labels, ({ uses }) => usesStated(uses), ({ uses }) => usesNamed(uses)),
    sideEffects: agreed(withEffects, effects, effects),
  };
}
