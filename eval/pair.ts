import type { Medicine } from "@/lib/records";
import type { MedicineLabel } from "./labels";
import { medicineName } from "./score";

/** Names closer than this are the same line, misread. */
const SIMILAR = 0.5;

const pairsOf = (text: string) => Array.from({ length: Math.max(text.length - 1, 0) }, (_, i) => text.slice(i, i + 2));

/** Dice's coefficient on letter pairs: 1 for the same name, 0 for nothing shared. */
function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const [first, second] = [pairsOf(a), pairsOf(b)];
  const shared = first.filter((pair) => second.includes(pair)).length;
  return Math.min(1, (2 * shared) / (first.length + second.length || 1));
}

/**
 * Which line the app listed for each labelled line: by name first, then any left
 * over in the order written. `extra` counts listed lines that match no label.
 */
export function pairLines(labels: MedicineLabel[], medicines: Medicine[]) {
  const candidates = labels
    .flatMap((label, line) =>
      medicines.map((medicine, listed) => ({
        line,
        listed,
        closeness: similarity(medicineName(label.name), medicineName(medicine.name.value ?? "")),
      })),
    )
    .filter(({ closeness }) => closeness >= SIMILAR)
    .sort((a, b) => b.closeness - a.closeness || Math.abs(a.line - a.listed) - Math.abs(b.line - b.listed));

  const paired = new Map<number, number>();
  const taken = new Set<number>();
  for (const { line, listed } of candidates) {
    if (paired.has(line) || taken.has(listed)) continue;
    paired.set(line, listed);
    taken.add(listed);
  }
  const left = medicines.map((_, listed) => listed).filter((listed) => !taken.has(listed));

  let next = 0;
  const lines = labels.map((label, line) => {
    const listed = paired.get(line) ?? left[next++];
    return { label, medicine: listed === undefined ? null : medicines[listed] };
  });
  return { lines, extra: Math.max(left.length - next, 0) };
}
