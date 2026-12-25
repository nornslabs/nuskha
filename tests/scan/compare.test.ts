import { describe, expect, test } from "vitest";
import { comparePrescriptions } from "@/lib/scan/compare";
import { aMedicine } from "../contract/records";

describe("comparePrescriptions", () => {
  test("notes a repeat when medicine name and strength match, with no mismatch", () => {
    const prev = [{ ...aMedicine("Telmisartan"), strength: { value: "40 mg", state: "ok" as const } }];
    const curr = [{ ...aMedicine("telmisartan"), strength: { value: "40 mg", state: "ok" as const } }];

    const result = comparePrescriptions(curr, prev);
    expect(result).not.toBeNull();
    expect(result?.hasMismatch).toBe(false);
    expect(result?.closingLine).toBeNull();
    expect(result?.items).toHaveLength(1);
    expect(result?.items[0].kind).toBe("repeat");
    expect(result?.spokenLine.toLowerCase()).not.toContain("disease");
  });

  test("flags different strength, older-only medicine, and ends with pharmacist/doctor confirmation", () => {
    const prev = [
      { ...aMedicine("Metformin"), strength: { value: "500 mg", state: "ok" as const } },
      { ...aMedicine("Atorvastatin"), strength: { value: "10 mg", state: "ok" as const } },
    ];
    const curr = [
      { ...aMedicine("Metformin"), strength: { value: "850 mg", state: "ok" as const } },
    ];

    const result = comparePrescriptions(curr, prev);
    expect(result).not.toBeNull();
    expect(result?.hasMismatch).toBe(true);
    expect(result?.items.some((i) => i.kind === "different_strength")).toBe(true);
    expect(result?.items.some((i) => i.kind === "only_in_older")).toBe(true);
    expect(result?.closingLine).toBe("Please confirm with your doctor or pharmacist which prescription to follow.");
    expect(result?.spokenLine).toContain("Same medicine, different strength");
    expect(result?.spokenLine.endsWith("Please confirm with your doctor or pharmacist which prescription to follow.")).toBe(true);
    expect(result?.spokenLine.toLowerCase()).not.toContain("disease");
  });

  test("reports no overlap when prescriptions share no medicines", () => {
    const prev = [aMedicine("Amlodipine")];
    const curr = [aMedicine("Paracetamol")];

    const result = comparePrescriptions(curr, prev);
    expect(result).not.toBeNull();
    expect(result?.hasMismatch).toBe(true);
    expect(result?.items[0].kind).toBe("no_overlap");
    expect(result?.spokenLine).toContain("share no medicines");
    expect(result?.spokenLine.endsWith("Please confirm with your doctor or pharmacist which prescription to follow.")).toBe(true);
    expect(result?.spokenLine.toLowerCase()).not.toContain("disease");
  });
});
