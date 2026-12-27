import type { Field, Medicine } from "@/lib/records";
import type { PaperDetails } from "./paper";

function normalizeToken(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function fillField<T>(target: Field<T>, source: Field<T>): Field<T> {
  if (target.value !== null && target.state !== "missing") return target;
  if (source.value === null || source.state === "missing") return target;
  return { ...source };
}

function mergeEmptyFields(target: Medicine, source: Medicine): void {
  target.genericName = fillField(target.genericName, source.genericName);
  target.strength = fillField(target.strength, source.strength);
  target.form = fillField(target.form, source.form);
  target.dose = fillField(target.dose, source.dose);
  target.frequency = fillField(target.frequency, source.frequency);
  target.timesPerDay = fillField(target.timesPerDay, source.timesPerDay);
  target.boxes = fillField(target.boxes, source.boxes);
  target.whenNeeded = fillField(target.whenNeeded, source.whenNeeded);
  target.foodTiming = fillField(target.foodTiming, source.foodTiming);
  target.days = fillField(target.days, source.days);
  target.otherInstructions = fillField(target.otherInstructions, source.otherInstructions);
  target.originalLine = fillField(target.originalLine, source.originalLine);
  if (!target.bbox && source.bbox) {
    target.bbox = source.bbox;
    if (source.pageIndex !== undefined) target.pageIndex = source.pageIndex;
  }
}

function differsText(a: Field<string>, b: Field<string>): boolean {
  if (!a.value || !b.value) return false;
  return normalizeToken(a.value) !== normalizeToken(b.value);
}

function differsNumber(a: Field<number>, b: Field<number>): boolean {
  if (a.value === null || b.value === null) return false;
  return a.value !== b.value;
}

function hasConflict(a: Medicine, b: Medicine): boolean {
  return (
    differsText(a.strength, b.strength) ||
    differsText(a.dose, b.dose) ||
    differsNumber(a.timesPerDay, b.timesPerDay) ||
    differsNumber(a.days, b.days)
  );
}

export type PageMedicines = {
  pageIndex: number;
  medicines: Medicine[];
};

/**
 * Merge medicines across pages in page_index order (6.13):
 * - Deduplicate by normalised brand_name + strength, filling empty fields from later pages.
 * - If the same medicine appears with a different strength, dose, frequency_per_day, or
 *   duration_days, keep both entries and mark conflict: true.
 */
export function mergePageMedicines(pages: PageMedicines[]): Medicine[] {
  const ordered = [...pages].sort((a, b) => a.pageIndex - b.pageIndex);
  const merged: Medicine[] = [];

  for (const page of ordered) {
    for (const raw of page.medicines) {
      const candidate: Medicine = { ...raw, pageIndex: raw.pageIndex ?? page.pageIndex };
      const nameKey = normalizeToken(candidate.name.value);
      if (!nameKey) {
        merged.push(candidate);
        continue;
      }

      const sameName = merged.filter((existing) => normalizeToken(existing.name.value) === nameKey);
      if (sameName.length === 0) {
        merged.push(candidate);
        continue;
      }

      const strengthKey = normalizeToken(candidate.strength.value);
      const exactMatch = sameName.find((existing) => {
        const existingStrength = normalizeToken(existing.strength.value);
        return existingStrength === strengthKey && !hasConflict(existing, candidate);
      });

      if (exactMatch) {
        mergeEmptyFields(exactMatch, candidate);
        continue;
      }

      const conflicting = sameName.filter((existing) => hasConflict(existing, candidate));
      if (conflicting.length > 0) {
        for (const existing of conflicting) existing.conflict = true;
        candidate.conflict = true;
        merged.push(candidate);
        continue;
      }

      // Same name, one has strength and the other doesn't (no conflict): fill empty fields.
      mergeEmptyFields(sameName[0], candidate);
    }
  }

  return merged;
}

/** Take the first non-null value for each paper-level detail across pages. */
export function mergePagePapers(papers: Array<PaperDetails | null | undefined>): PaperDetails {
  const result: PaperDetails = {
    patientName: null,
    patientAge: null,
    doctorName: null,
    advice: null,
  };
  for (const paper of papers) {
    if (!paper) continue;
    if (result.patientName === null && paper.patientName !== null) result.patientName = paper.patientName;
    if (result.patientAge === null && paper.patientAge !== null) result.patientAge = paper.patientAge;
    if (result.doctorName === null && paper.doctorName !== null) result.doctorName = paper.doctorName;
    if (result.advice === null && paper.advice !== null) result.advice = paper.advice;
  }
  return result;
}
