// Tools and formatting for comparing with an older prescription for the same person (A6, R12.14).
import { z } from "zod";
import { askCopy } from "@/lib/answer/copy";
import { modelSource } from "@/lib/answer/grounding";
import { personLabelSchema, type Language, type Medicine, type SavedPrescription } from "@/lib/records";
import { compareTwoPrescriptions, type PrescriptionComparison } from "@/lib/saved/diff";
import { getServices } from "@/lib/services";
import type { AgentTool } from "./tools";

export type HistoryState = {
  needsPerson: boolean;
  noneFound: boolean;
  person: string | null;
  olderPrescription: SavedPrescription | null;
  comparison: PrescriptionComparison | null;
};

type HistoryInput = {
  medicines: Medicine[];
  person: string | null;
  scan: { id: string; conversationId: string | null; createdAt?: string } | null;
  userId: string | null;
};

const CANONICAL_PEOPLE: ReadonlyArray<[RegExp, string]> = [
  [/^(?:mom|mother|mum|mummy|माँ|मां|मम्मी|अम्मा|அம்மா)$/iu, "Mom"],
  [/^(?:dad|father|papa|पापा|पिता|पिताजी|अप्पा|அப்பா)$/iu, "Dad"],
  [/^(?:me|myself|mine|मैं|मेरे|मेरे\s+लिए|खुद|நான்|எனக்கு)$/iu, "Me"],
];

/** Extracts a person label from a patient's reply to "Who is this prescription for?". */
export function extractPersonLabel(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 60 || /[?？]/.test(trimmed)) return null;

  let cleaned = trimmed
    .replace(/[.!।,]+$/u, "")
    .replace(/^(?:it'?s\s+for|this\s+is\s+for|it\s+is\s+for|for|this\s+is|it'?s)\s+/i, "")
    .replace(/'s$/i, "")
    .replace(/\s+(?:के\s+लिए|का|की|के)$/u, "")
    .trim();

  // Tamil dative/benefactive suffixes ("அம்மாவுக்கு" -> "அம்மா", "அப்பாவுக்கு" -> "அப்பா").
  cleaned = cleaned.replace(/(.+?)(?:வுக்கு|க்காக|க்கானது|க்கு)$/u, "$1").trim();
  if (!cleaned) return null;

  for (const [pattern, canonical] of CANONICAL_PEOPLE) {
    if (pattern.test(cleaned)) return canonical;
  }

  const parsed = personLabelSchema.safeParse(cleaned);
  return parsed.success ? parsed.data : null;
}

/** Formats a prescription comparison in the patient's language, never using "stopped" (R12.14). */
export function formatComparison(comparison: PrescriptionComparison, language: Language): string {
  const { compare } = askCopy(language);
  const sections: string[] = [];

  if (comparison.added.length > 0) {
    sections.push(compare.added(comparison.added.join(", ")));
  }
  if (comparison.changed.length > 0) {
    const details = comparison.changed.map(({ medicine, changes }) => {
      const parts = changes.map((c) =>
        c.field === "name"
          ? `${c.previous} ${compare.to} ${c.current}`
          : `${compare.fields[c.field]} ${c.previous} ${compare.to} ${c.current}`,
      );
      return `${medicine} (${parts.join(", ")})`;
    });
    sections.push(compare.changed(details.join("; ")));
  }
  if (comparison.notOnNewPaper.length > 0) {
    sections.push(compare.notOnNewPaper(comparison.notOnNewPaper.join(", ")));
  }
  if (comparison.unclear.length > 0) {
    const details = comparison.unclear.map(
      ({ medicine, fields }) => `${medicine} (${fields.map((f) => compare.fields[f]).join(", ")})`,
    );
    sections.push(compare.unclear(details.join("; ")));
  }

  return sections.length > 0 ? sections.join(" ") : compare.same;
}

/**
 * Creates the per-turn history tools and mutable state checked by A8 after the loop.
 * `complete` makes the comparison that a reply speaks of but the model had no call left for.
 */
export function createHistoryTools(input: HistoryInput): { tools: AgentTool[]; state: HistoryState; complete(): Promise<void> } {
  const state: HistoryState = {
    needsPerson: false,
    noneFound: false,
    person: input.person,
    olderPrescription: null,
    comparison: null,
  };

  async function findOlder(): Promise<SavedPrescription | null> {
    const person = input.person?.trim();
    if (!person) {
      state.needsPerson = true;
      return null;
    }
    if (!input.userId || !input.scan?.id) {
      state.noneFound = true;
      return null;
    }
    const all = await getServices().database.listUserPrescriptions(input.userId);
    const target = person.toLowerCase();
    const older = all.find(
      (rx) =>
        rx.id !== input.scan!.id &&
        rx.person !== null &&
        rx.person.trim().toLowerCase() === target &&
        (!input.scan?.createdAt || rx.createdAt <= input.scan.createdAt),
    ) ?? null;

    if (!older) state.noneFound = true;
    else state.olderPrescription = older;
    return older;
  }

  const getPrescriptionTool: AgentTool = {
    name: "get_prescription",
    description: "Finds one older prescription for the same person to compare with.",
    input: z.strictObject({}),
    async run() {
      const older = state.olderPrescription ?? (await findOlder());
      if (state.needsPerson) return { status: "needs_person" };
      if (!older) return { status: "none_found", person: input.person };
      return {
        status: "found",
        prescription: {
          id: older.id,
          createdAt: older.createdAt,
          person: older.person,
          medicines: older.medicines.map((medicine, index) => modelSource(medicine, index)),
        },
      };
    },
  };

  async function compare(): Promise<PrescriptionComparison | null> {
    const older = state.olderPrescription ?? (await findOlder());
    if (older) state.comparison = compareTwoPrescriptions({ medicines: input.medicines }, older);
    return state.comparison;
  }

  const comparePrescriptionsTool: AgentTool = {
    name: "compare_prescriptions",
    description: "Compares the current prescription with the older prescription for the same person.",
    input: z.strictObject({}),
    async run() {
      const comparison = await compare();
      if (state.needsPerson) return { status: "needs_person" };
      if (!comparison) return { status: "none_found", person: input.person };
      return {
        status: "compared",
        comparison: {
          added: comparison.added,
          notOnNewPaper: comparison.notOnNewPaper,
          changed: comparison.changed,
          unclear: comparison.unclear,
        },
      };
    },
  };

  const complete = async () => {
    if (!state.comparison && !state.noneFound && !state.needsPerson) await compare();
  };
  return { tools: [getPrescriptionTool, comparePrescriptionsTool], state, complete };
}
