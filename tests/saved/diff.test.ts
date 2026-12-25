import { describe, expect, it } from "vitest";
import { diffPrescriptions } from "@/lib/saved/diff";
import { aMedicine } from "../contract/records";

describe("diffPrescriptions (#115)", () => {
  it("reports added, stopped, changed, and duplicate medicines with pharmacist warning", () => {
    const lastMonth = {
      medicines: [
        {
          ...aMedicine("Telma 40"),
          genericName: { value: "Telmisartan", state: "ok" as const },
          strength: { value: "40 mg", state: "ok" as const },
          frequency: { value: "0-0-1", state: "ok" as const },
        },
        {
          ...aMedicine("Atorva 10"),
          genericName: { value: "Atorvastatin", state: "ok" as const },
          strength: { value: "10 mg", state: "ok" as const },
        },
      ],
    };
    const thisMonth = {
      medicines: [
        {
          ...aMedicine("Telma 20"),
          genericName: { value: "Telmisartan", state: "ok" as const },
          strength: { value: "20 mg", state: "ok" as const },
          frequency: { value: "0-0-1", state: "ok" as const },
        },
        {
          ...aMedicine("Dolo 650"),
          genericName: { value: "Paracetamol", state: "ok" as const },
          strength: { value: "650 mg", state: "ok" as const },
        },
      ],
    };

    const diff = diffPrescriptions(thisMonth, lastMonth);
    expect(diff.added).toEqual(["Dolo 650"]);
    expect(diff.stopped).toEqual(["Atorva 10"]);
    expect(diff.changed).toEqual([{ medicine: "Telma 20", details: "strength 40 mg -> 20 mg" }]);
    expect(diff.duplicates).toEqual([
      {
        medicine: "Telma 20",
        warning: "The same medicine is on both, ask your pharmacist before taking it twice.",
      },
    ]);
  });
});
