// Rows of `medicine_info` that a person wrote, for medicines no American label covers,
// such as Indian brands. They are told by having something to say and no label. What
// is said of them is still only the app's own plain names (terms.ts).
import type { MedicineInfoRecord } from "@/lib/services/types";
import { sideEffectsStated, usesStated } from "./statements";
import { plainTerm, type Topic } from "./terms";

type Info = Pick<MedicineInfoRecord, "uses" | "sideEffects">;

const STATED: Readonly<Record<Topic, (text: string) => string[]>> = { uses: usesStated, sideEffects: sideEffectsStated };

export const isByHand = ({ labelId, uses, sideEffects }: MedicineInfoRecord): boolean =>
  labelId === null && uses.length + sideEffects.length > 0;

/** Each phrase is a plain name ("cough"), or is read as a label is ("Relief of cough with mucus"). */
function plainNames(topic: Topic, phrases: readonly string[]): string[] {
  return [...new Set(phrases.flatMap((phrase) => {
    const term = plainTerm(topic, phrase);
    return term ? [term] : STATED[topic](phrase);
  }))];
}

/** What the row says, in plain names and in its order. */
export const infoByHand = ({ uses, sideEffects }: Info): Info => ({
  uses: plainNames("uses", uses), sideEffects: plainNames("sideEffects", sideEffects),
});
