import type { Medicine } from "@/lib/records";

export type ComparisonItem = {
  kind: "repeat" | "different_strength" | "only_in_older" | "no_overlap";
  medicineName: string;
  message: string;
};

export type PrescriptionComparison = {
  items: ComparisonItem[];
  hasMismatch: boolean;
  closingLine: string | null;
  spokenLine: string;
};

const MISMATCH_CLOSING = "Please confirm with your doctor or pharmacist which prescription to follow.";

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function medicineLabel(medicine: Medicine): string {
  const name = medicine.name.value?.trim() || "Medicine";
  const strength = medicine.strength.value?.trim();
  const dose = medicine.dose.value?.trim();
  return [name, strength, dose].filter(Boolean).join(" ");
}

/**
 * Compares a newly extracted prescription's medicines against earlier scans in the
 * same conversation by normalised brand name and strength/dose.
 * Never mentions a disease, never advises which prescription to follow, and never
 * suggests changing or stopping any dose.
 */
export function comparePrescriptions(
  currentMedicines: readonly Medicine[],
  earlierMedicines: readonly Medicine[],
): PrescriptionComparison | null {
  if (currentMedicines.length === 0 || earlierMedicines.length === 0) {
    return null;
  }

  const earlierByName = new Map<string, Medicine[]>();
  for (const med of earlierMedicines) {
    const key = normalizeText(med.name.value);
    if (!key) continue;
    const list = earlierByName.get(key) ?? [];
    list.push(med);
    earlierByName.set(key, list);
  }

  const currentNames = new Set<string>();
  const items: ComparisonItem[] = [];
  let hasOverlap = false;
  let hasMismatch = false;

  for (const current of currentMedicines) {
    const key = normalizeText(current.name.value);
    if (!key) continue;
    currentNames.add(key);

    const matches = earlierByName.get(key);
    if (!matches || matches.length === 0) continue;

    hasOverlap = true;
    const currentStrength = normalizeText(current.strength.value);
    const currentDose = normalizeText(current.dose.value);
    const exactMatch = matches.find((prev) => {
      const prevStrength = normalizeText(prev.strength.value);
      const prevDose = normalizeText(prev.dose.value);
      const strengthSame = prevStrength === currentStrength;
      const doseSame = !prevDose || !currentDose || prevDose === currentDose;
      return strengthSame && doseSame;
    });

    const displayName = current.name.value?.trim() || "Medicine";
    if (exactMatch) {
      items.push({
        kind: "repeat",
        medicineName: displayName,
        message: `${medicineLabel(current)} is a repeat from an earlier prescription.`,
      });
    } else {
      hasMismatch = true;
      const prevLabel = medicineLabel(matches[0]);
      const currLabel = medicineLabel(current);
      items.push({
        kind: "different_strength",
        medicineName: displayName,
        message: `Same medicine, different strength: ${prevLabel} earlier vs ${currLabel} now. Ask your pharmacist which one to take.`,
      });
    }
  }

  for (const [key, prevList] of earlierByName) {
    if (currentNames.has(key)) continue;
    hasMismatch = true;
    const prev = prevList[0];
    const displayName = prev.name.value?.trim() || "Medicine";
    items.push({
      kind: "only_in_older",
      medicineName: displayName,
      message: `${medicineLabel(prev)} from the earlier prescription is not on the new prescription.`,
    });
  }

  if (!hasOverlap) {
    hasMismatch = true;
    items.unshift({
      kind: "no_overlap",
      medicineName: "",
      message: "The two prescriptions share no medicines.",
    });
  }

  if (items.length === 0) return null;

  const closingLine = hasMismatch ? MISMATCH_CLOSING : null;
  const spokenParts = items.map((item) => item.message);
  if (closingLine) spokenParts.push(closingLine);

  return {
    items,
    hasMismatch,
    closingLine,
    spokenLine: spokenParts.join(" "),
  };
}
