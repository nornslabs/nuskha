import type { Medicine, SavedPrescription } from "@/lib/records";

export type DiffChange = {
  medicine: string;
  details: string;
};

export type DuplicateWarning = {
  medicine: string;
  warning: string;
};

export type ComparisonField = "name" | "strength" | "dose" | "frequency" | "days";

export type ComparisonChange = {
  medicine: string;
  field: ComparisonField;
  previous: string;
  current: string;
};

export type ComparisonUnclear = {
  medicine: string;
  fields: ComparisonField[];
};

export type PrescriptionComparison = {
  added: string[];
  notOnNewPaper: string[];
  changed: { medicine: string; changes: ComparisonChange[] }[];
  unclear: ComparisonUnclear[];
  duplicates: DuplicateWarning[];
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

function compareFields(
  medicine: string,
  curr: Medicine,
  prev: Medicine,
): { changes: ComparisonChange[]; unclear: ComparisonField[] } {
  const changes: ComparisonChange[] = [];
  const unclear: ComparisonField[] = [];

  const textFields: readonly ("strength" | "dose" | "frequency")[] = ["strength", "dose", "frequency"];
  for (const field of textFields) {
    const c = curr[field];
    const p = prev[field];
    if (c.state === "check" || p.state === "check") {
      unclear.push(field);
      continue;
    }
    if (c.state === "ok" && p.state === "ok" && c.value && p.value && c.value.toLowerCase() !== p.value.toLowerCase()) {
      changes.push({ medicine, field, previous: p.value, current: c.value });
    }
  }

  if (curr.days.state === "check" || prev.days.state === "check") {
    unclear.push("days");
  } else if (
    curr.days.state === "ok" &&
    prev.days.state === "ok" &&
    curr.days.value !== null &&
    prev.days.value !== null &&
    curr.days.value !== prev.days.value
  ) {
    changes.push({ medicine, field: "days", previous: String(prev.days.value), current: String(curr.days.value) });
  }

  return { changes, unclear };
}

/**
 * Compare two prescriptions (current vs previous) with structured changes,
 * unclear fields (never reported as a change), and missing medicines as `notOnNewPaper` (R12.14).
 */
export function compareTwoPrescriptions(
  current: Pick<SavedPrescription, "medicines">,
  previous: Pick<SavedPrescription, "medicines">,
): PrescriptionComparison {
  const added: string[] = [];
  const notOnNewPaper: string[] = [];
  const changed: { medicine: string; changes: ComparisonChange[] }[] = [];
  const unclear: ComparisonUnclear[] = [];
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

    const { changes, unclear: unclearFields } = compareFields(currLabel, currMed, prevMed);
    if (currMed.name.state === "check" || prevMed.name.state === "check") {
      unclearFields.unshift("name");
    } else if (currLabel.toLowerCase() !== prevLabel.toLowerCase() && changes.length === 0) {
      changes.push({ medicine: currLabel, field: "name", previous: prevLabel, current: currLabel });
    }

    if (changes.length > 0) changed.push({ medicine: currLabel, changes });
    if (unclearFields.length > 0) unclear.push({ medicine: currLabel, fields: unclearFields });
  }

  previous.medicines.forEach((prevMed, idx) => {
    if (!prevMatched.has(idx)) {
      const label = displayLabel(prevMed);
      if (label !== "Unknown medicine") notOnNewPaper.push(label);
    }
  });

  return { added, notOnNewPaper, changed, unclear, duplicates };
}

/**
 * Compare two saved prescriptions (current vs previous) to report added, stopped,
 * changed medicines and duplicate-medicine warnings directed to the pharmacist (S3).
 */
export function diffPrescriptions(
  current: Pick<SavedPrescription, "medicines">,
  previous: Pick<SavedPrescription, "medicines">,
): PrescriptionDiff {
  const { added, notOnNewPaper, changed, duplicates } = compareTwoPrescriptions(current, previous);
  return {
    added,
    stopped: notOnNewPaper,
    changed: changed.map(({ medicine, changes }) => ({
      medicine,
      details: changes
        .map((c) => (c.field === "name" ? `${c.previous} -> ${c.current}` : `${c.field} ${c.previous} -> ${c.current}`))
        .join(", "),
    })),
    duplicates,
  };
}
