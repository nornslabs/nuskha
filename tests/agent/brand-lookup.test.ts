import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeServices, fakes } from "@/lib/fakes";
import { brandIngredients } from "@/lib/medicine-info/brands";
import { lookUpMedicine } from "@/lib/medicine-info/lookup";
import { picking } from "./scripted";

const TELMISARTAN_LABEL = {
  id: "label-telmisartan",
  openfda: { generic_name: ["TELMISARTAN"], substance_name: ["TELMISARTAN"], route: ["ORAL"] },
  indications_and_usage: ["Indicated for the treatment of hypertension."],
  adverse_reactions: ["Common adverse reactions include dizziness and back pain."],
};

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
});

describe("Indian brand to generic resolution", () => {
  test("maps common Indian brands to sorted openFDA generic ingredients", () => {
    expect(brandIngredients(["telma"])).toEqual(["telmisartan"]);
    expect(brandIngredients(["Augmentin"])).toEqual(["amoxicillin", "clavulanate"]);
    expect(brandIngredients(["montair  lc"])).toEqual(["levocetirizine", "montelukast"]);
    expect(brandIngredients(["shelcal"])).toEqual(["calcium carbonate", "cholecalciferol"]);
    expect(brandIngredients(["ascoril"])).toEqual(["ambroxol", "guaifenesin", "levosalbutamol"]);
    expect(brandIngredients(["unknownbrand"])).toBeNull();
  });

  test("resolves a brand cached as not_found to its generic openFDA label", async () => {
    await fakeServices.database.saveMedicineInfo({
      name: "telma",
      labelId: null,
      uses: [],
      sideEffects: [],
      fetchedAt: new Date().toISOString(),
    });
    fakes.medicineLabels(TELMISARTAN_LABEL);
    fakes.sarvamChatResponse(picking(["high blood pressure"], ["dizziness", "back pain"]));

    const result = await lookUpMedicine(["telma"]);

    expect(result).toEqual({
      status: "found",
      source: "label",
      info: { uses: ["high blood pressure"], sideEffects: ["dizziness", "back pain"] },
    });
    expect(await fakeServices.database.findMedicineInfo("telmisartan")).toMatchObject({
      name: "telmisartan",
      labelId: "label-telmisartan",
      uses: ["high blood pressure"],
    });
  });

  test("prefers a hand-written row for the brand over generic lookup", async () => {
    await fakeServices.database.saveMedicineInfo({
      name: "montair lc",
      labelId: null,
      uses: ["hay fever"],
      sideEffects: ["drowsiness"],
      fetchedAt: new Date().toISOString(),
    });

    const result = await lookUpMedicine(["montair lc"]);

    expect(result).toEqual({
      status: "found",
      source: "by_hand",
      info: { uses: ["hay fever"], sideEffects: ["drowsiness"] },
    });
    expect(fakes.medicineLabelRequests()).toHaveLength(0);
  });
});
