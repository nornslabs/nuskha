import { describe, expect, test } from "vitest";
import { computeMedicineQuantity } from "@/lib/schedule/quantity";
import { absent, medicine, ok } from "../agent/asking";

describe("computeMedicineQuantity", () => {
  test("computes exact tablet count from boxes and days", () => {
    const med = medicine("Telma", [1, 0, 1], "After", 5);
    expect(computeMedicineQuantity(med)).toEqual({
      dailyDoses: 2,
      days: 5,
      requiredQty: 10,
      unit: "tablets",
      totalMl: null,
      isNonSolid: false,
    });
  });

  test("computes total doses and total ml for syrups without guessing bottle count", () => {
    const ascoril = medicine("Ascoril", [1, 0, 1], "After", 5, {
      strength: ok("100 ml"),
      form: ok("syrup"),
      dose: ok("5 ml"),
    });
    expect(computeMedicineQuantity(ascoril)).toEqual({
      dailyDoses: 2,
      days: 5,
      requiredQty: 10,
      unit: "doses",
      totalMl: 50,
      isNonSolid: true,
    });
  });

  test("returns requiredQty null when days are missing or unclear", () => {
    const unclear = medicine("Pantocid", [1, 0, 0], "Before", 5, {
      days: { value: 5, state: "check" },
    });
    expect(computeMedicineQuantity(unclear)).toMatchObject({
      dailyDoses: 1,
      days: null,
      requiredQty: null,
    });

    const missing = medicine("Pantocid", [1, 0, 0], "Before", 5, {
      days: absent,
    });
    expect(computeMedicineQuantity(missing)).toMatchObject({
      dailyDoses: 1,
      days: null,
      requiredQty: null,
    });
  });

  test("returns null dailyDoses and requiredQty for as-needed medicines", () => {
    const prn = medicine("Crocin", null, null, 5, {
      whenNeeded: ok(true),
    });
    expect(computeMedicineQuantity(prn)).toMatchObject({
      dailyDoses: null,
      requiredQty: null,
    });
  });
});
