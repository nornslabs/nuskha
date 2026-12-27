import { certainMedicine } from "@/lib/readable";
import type { Medicine } from "@/lib/records";

/**
 * The same fields the V1 answer code sends. Its own `modelSource` is private, and
 * the ticket that builds the agent moves it, so it is repeated here until then.
 */
export function modelSource(saved: Medicine, index: number) {
  const { name, genericName, strength, form, dose, frequency, foodTiming, days, otherInstructions, originalLine } =
    certainMedicine(saved);
  return { index, name, genericName, strength, form, dose, frequency, foodTiming, days, otherInstructions, originalLine };
}
