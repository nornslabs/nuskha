// Tool for looking up general medicine information from openFDA / cache (A6, A7, R12.13-R12.19).
import { z } from "zod";
import { lookupCandidates } from "@/lib/medicine-info/aliases";
import type { Medicine } from "@/lib/records";
import { getServices } from "@/lib/services";
import type { MedicineInfoRecord } from "@/lib/services/types";
import type { AgentTool } from "./tools";

export type LookupState = {
  attempted: boolean;
  found: MedicineInfoRecord[];
};

/** Creates the per-turn lookup_medicine tool. Accepts only medicine indexes on this prescription (R12.13). */
export function createLookupTools(medicines: Medicine[]): { tools: AgentTool[]; state: LookupState } {
  const state: LookupState = { attempted: false, found: [] };

  const lookupMedicineTool: AgentTool = {
    name: "lookup_medicine",
    description:
      "Looks up general uses, common side effects, and food information for one medicine on this prescription by its medicineIndex.",
    input: z.strictObject({ medicineIndex: z.number().int().nonnegative() }),
    async run({ medicineIndex }: { medicineIndex: number }) {
      state.attempted = true;
      const medicine = medicines[medicineIndex];
      if (!medicine) return { status: "not_found" };

      const candidates = lookupCandidates(medicine);
      for (const candidate of candidates) {
        const record = await getServices().medicineInfo.lookup(candidate);
        if (record) {
          state.found.push(record);
          return {
            status: "found",
            info: {
              name: record.name,
              uses: record.uses,
              sideEffects: record.sideEffects,
              food: record.food,
              patientInfo: record.patientInfo,
            },
          };
        }
      }
      return { status: "not_found" };
    },
  };

  return { tools: [lookupMedicineTool], state };
}
