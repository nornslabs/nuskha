import type { MedicineLabelService } from "@/lib/services/types";
import { state } from "./state";

/** Finds as openFDA does: a label that names more than what was asked for is found too. */
export const fakeMedicineLabels: MedicineLabelService = {
  async find(ingredients) {
    state.medicineLabelRequests.push([...ingredients]);
    const failure = state.medicineLabelFailure.get("current");
    if (failure) throw failure;
    return structuredClone(state.medicineLabels.filter(({ openfda }) =>
      ingredients.every((name) => [...openfda.generic_name, ...(openfda.substance_name ?? [])].join().toUpperCase().includes(name.toUpperCase()))));
  },
};
