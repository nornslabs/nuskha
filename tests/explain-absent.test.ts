import { describe, expect, test } from "vitest";
import { fixedExplanation } from "@/lib/explain/fallback";
import type { Medicine } from "@/lib/records";
import { aMedicine } from "./contract/records";

const absent = { value: null, state: "missing" as const };
const clear: Medicine = {
  ...aMedicine("Aspirin"),
  dose: absent,
  form: absent,
  genericName: absent,
  otherInstructions: absent,
};
const spoken = (medicine: Medicine) => fixedExplanation([medicine], "en-IN").medicines[0].sentence;

describe("what the fixed explanation warns about", () => {
  test("says nothing about details that are simply not on the paper", () => {
    expect(spoken(clear)).not.toMatch(/not clear|not written|confirm/i);
  });

  test("says how often and how many days are not written", () => {
    const sentence = spoken({ ...clear, frequency: absent, timesPerDay: absent, days: absent });

    expect(sentence).toContain("Not written: how often, number of days.");
    expect(sentence).not.toContain("confirm");
  });

  test("names what is written but cannot be read", () => {
    const sentence = spoken({ ...clear, strength: { value: "40 mg", state: "missing" } });

    expect(sentence).toContain("Not clear: strength. Please confirm with your pharmacist.");
    expect(sentence).not.toContain("40 mg");
  });

  test("reads out an unrecognised frequency as written", () => {
    const sentence = spoken({
      ...clear,
      frequency: { value: "morning and evening", state: "check" },
      timesPerDay: absent,
    });

    expect(sentence).toContain("It looks like your paper says: morning and evening, but I am not certain. Please confirm with your pharmacist.");
  });
});
