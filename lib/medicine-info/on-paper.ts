// Which medicine a line of the prescription is, for looking it up, and what to call it.
import { isUnclear } from "@/lib/field-state";
import { certainMedicine } from "@/lib/readable";
import type { Field, Medicine } from "@/lib/records";
import { isKnownIngredient } from "./known-medicines";
import { baseOf, ingredientsIn, isTakenByMouth, strengthsIn, withoutStrength } from "./names";
import { isPlainName } from "./phrases";

const certain = ({ value, state }: Field<string>) => (state === "ok" ? value?.trim() || null : null);

const plain = (written: string | null): string | null => {
  const name = written && withoutStrength(written);
  return name && isPlainName(name) ? name : null;
};

/** What to call it aloud: the name as written, or else the generic name. Null when neither is just a name. */
export function spokenName(saved: Medicine): string | null {
  const medicine = certainMedicine(saved);
  return plain(certain(medicine.name)) ?? plain(certain(medicine.genericName));
}

const basesOf = (ingredients: readonly string[]) => ingredients.map(baseOf);
const wordsOf = (name: string) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Whether the name says it is another medicine than the generic name does: one is a
 * combination that the other is only part of ("Telmisartan H"), or both are known
 * and differ. A brand name says nothing of what is in it.
 */
function contradicts(name: string, generic: readonly string[]): boolean {
  const named = ingredientsIn(name);
  const bases = basesOf(generic);
  if (named && basesOf(named).join("+") === bases.join("+")) return false;
  if (/[+&,/]|\b(?:and|with|plus)\b/iu.test(withoutStrength(name))) return true;
  const words = wordsOf(withoutStrength(name));
  return bases.some((base) => wordsOf(base).every((word) => words.includes(word))) || Boolean(named?.every(isKnownIngredient));
}

/** Its ingredients, or null when it is not certain which medicine it is, or it is not taken by mouth. */
export function ingredientsOnPaper(saved: Medicine): string[] | null {
  if (!isTakenByMouth(saved.form.value) || isUnclear(saved.genericName)) return null;
  const medicine = certainMedicine(saved);
  const generic = certain(medicine.genericName);
  const written = generic ?? certain(medicine.name);
  const ingredients = written ? ingredientsIn(written) : null;
  if (!ingredients || !isPlainName(withoutStrength(written!))) return null;
  if (generic && saved.name.value && contradicts(saved.name.value, ingredients)) return null;
  // "40/12.5 mg" beside one name: the paper names only half of a combination.
  return strengthsIn(saved.strength.value ?? "") > ingredients.length ? null : ingredients;
}
