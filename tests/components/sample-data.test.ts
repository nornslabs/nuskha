import { describe, expect, it } from "vitest";
import { SAMPLE, savedSample } from "@/app/app/_sample/prescriptions";
import { savedPrescriptionSchema } from "@/lib/records";

describe("sample data", () => {
  it.each(Object.entries(SAMPLE))("%s has the shape of a saved prescription", (_, sample) => {
    expect(savedPrescriptionSchema.parse(sample)).toEqual(sample);
  });

  it("covers none, one and fifteen medicines", () => {
    expect([SAMPLE.none, SAMPLE.one, SAMPLE.fifteen].map((sample) => sample.medicines.length)).toEqual([0, 1, 15]);
  });

  it("lists saved prescriptions newest first", () => {
    const times = savedSample(new Date("2026-12-25T15:42:00Z")).map((sample) => Date.parse(sample.createdAt));
    expect(times).toEqual(times.toSorted((a, b) => b - a));
  });
});
