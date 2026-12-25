import type { Medicine, SavedPrescription } from "@/lib/records";

export type DiffChange = {
  medicine: string;
  details: string;
};

export type DuplicateWarning = {
  medicine: string;
  warning: string;
};

export type PrescriptionDiff = {
  added: string[];
  stopped: string[];
  changed: DiffChange[];
  duplicates: DuplicateWarning[];
};

const DUPLICATE_WARNING = "The same medicine is on both, ask your pharmacist before taking it twice.";

function normKey(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(tab|tablet|cap|capsule|syrup|mg|ml|mcg)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function medicineKeys(medicine: Medicine): { exact: string; base: string; generic: string } {
  const name = medicine.name.value ?? "";
  const exact = normKey(name);
  const base = exact.replace(/\b\d+\b/g, "").replace(/\s+/g, " ").trim();
  const generic = normKey(medicine.genericName.value);
  return { exact, base: base || exact, generic };
}

function displayLabel(medicine: Medicine): string {
  return medicine.name.value?.trim() || medicine.genericName.value?.trim() || "Unknown medicine";
}

function describeChanges(curr: Medicine, prev: Medicine): string[] {
  const diffs: string[] = [];
  if (
    curr.strength.state === "ok" &&
    prev.strength.state === "ok" &&
    curr.strength.value &&
    prev.strength.value &&
    curr.strength.value.toLowerCase() !== prev.strength.value.toLowerCase()
  ) {
    diffs.push(`strength ${prev.strength.value} -> ${curr.strength.value}`);
  }
  if (
    curr.frequency.state === "ok" &&
    prev.frequency.state === "ok" &&
    curr.frequency.value &&
    prev.frequency.value &&
    curr.frequency.value.toLowerCase() !== prev.frequency.value.toLowerCase()
  ) {
    diffs.push(`frequency ${prev.frequency.value} -> ${curr.frequency.value}`);
  }
  if (
    curr.days.state === "ok" &&
    prev.days.state === "ok" &&
    curr.days.value !== null &&
    prev.days.value !== null &&
    curr.days.value !== prev.days.value
  ) {
    diffs.push(`days ${prev.days.value} -> ${curr.days.value}`);
  }
  return diffs;
}

/**
 * Compare two saved prescriptions (current vs previous) to report added, stopped,
 * changed medicines and duplicate-medicine warnings directed to the pharmacist (S3).
 */
export function diffPrescriptions(
  current: Pick<SavedPrescription, "medicines">,
  previous: Pick<SavedPrescription, "medicines">,
): PrescriptionDiff {
  const added: string[] = [];
  const stopped: string[] = [];
  const changed: DiffChange[] = [];
  const duplicates: DuplicateWarning[] = [];
  const seenDuplicates = new Set<string>();

  const prevMatched = new Set<number>();

  for (const currMed of current.medicines) {
    const currKeys = medicineKeys(currMed);
    if (!currKeys.exact && !currKeys.generic) continue;

    let matchIndex = previous.medicines.findIndex((prevMed, idx) => {
      if (prevMatched.has(idx)) return false;
      const prevKeys = medicineKeys(prevMed);
      return Boolean(currKeys.exact && prevKeys.exact && currKeys.exact === prevKeys.exact);
    });

    if (matchIndex === -1) {
      matchIndex = previous.medicines.findIndex((prevMed, idx) => {
        if (prevMatched.has(idx)) return false;
        const prevKeys = medicineKeys(prevMed);
        return Boolean(
          (currKeys.base && prevKeys.base && currKeys.base === prevKeys.base) ||
            (currKeys.generic && prevKeys.generic && currKeys.generic === prevKeys.generic),
        );
      });
    }

    if (matchIndex === -1) {
      added.push(displayLabel(currMed));
      continue;
    }

    prevMatched.add(matchIndex);
    const prevMed = previous.medicines[matchIndex];
    const currLabel = displayLabel(currMed);
    const prevLabel = displayLabel(prevMed);

    const dupKey = currKeys.generic || currKeys.exact || currLabel.toLowerCase();
    if (!seenDuplicates.has(dupKey)) {
      seenDuplicates.add(dupKey);
      duplicates.push({ medicine: currLabel, warning: DUPLICATE_WARNING });
    }

    const fieldDiffs = describeChanges(currMed, prevMed);
    if (currLabel.toLowerCase() !== prevLabel.toLowerCase() && fieldDiffs.length === 0) {
      changed.push({ medicine: currLabel, details: `${prevLabel} -> ${currLabel}` });
    } else if (fieldDiffs.length > 0) {
      changed.push({ medicine: currLabel, details: fieldDiffs.join(", ") });
    }
  }

  previous.medicines.forEach((prevMed, idx) => {
    if (!prevMatched.has(idx)) {
      const label = displayLabel(prevMed);
      if (label !== "Unknown medicine") stopped.push(label);
    }
  });

  return { added, stopped, changed, duplicates };
}
