import { describe, expect, it } from "vitest";
import { answerTimeOfDay } from "@/lib/agent/time-of-day";
import type { Medicine } from "@/lib/records";

const makeMedicine = (
  name: string,
  strength: string,
  boxes: readonly [number, number, number] | null,
  frequency = "1-0-1",
  form = "tablet",
): Medicine => ({
  name: { value: name, state: "ok" },
  genericName: { value: null, state: "missing" },
  strength: { value: strength, state: "ok" },
  form: { value: form, state: "ok" },
  dose: { value: "1", state: "ok" },
  frequency: { value: frequency, state: "ok" },
  timesPerDay: { value: 2, state: "ok" },
  boxes: boxes ? { value: [boxes[0], boxes[1], boxes[2]], state: "ok" } : { value: null, state: "missing" },
  whenNeeded: { value: false, state: "ok" },
  foodTiming: { value: "After", state: "ok" },
  days: { value: 5, state: "ok" },
  otherInstructions: { value: null, state: "missing" },
  originalLine: { value: `${name} ${strength} ${frequency}`, state: "ok" },
  spokenSentence: null,
  clipPath: null,
});

const RX: Medicine[] = [
  makeMedicine("Telma 40", "40 mg", [1, 0, 1]),
  makeMedicine("Montair LC", "10 mg", [1, 0, 1]),
  makeMedicine("Ascoril", "100 ml", [1, 0, 1], "1-0-1", "syrup"),
];

describe("answerTimeOfDay", () => {
  it("answers only the named medicine for Banglish night-dose questions", () => {
    const result = answerTimeOfDay("Accha ami Telma 40 raater belay kota nebo?", RX, "bn-IN");
    expect(result).not.toBeNull();
    expect(result?.kind).toBe("answer");
    expect(result?.text).toContain("Telma 40");
    expect(result?.text).toContain("1-0-1");
    expect(result?.text).not.toContain("Montair LC");
    expect(result?.text).not.toContain("Ascoril");
  });

  it("answers with explicit breakdown in English when a medicine is named", () => {
    const result = answerTimeOfDay("How many pills of Telma 40 do I have to take in the night?", RX, "en-IN");
    expect(result).not.toBeNull();
    expect(result?.kind).toBe("answer");
    expect(result?.text).toContain("Telma 40");
    expect(result?.text).toContain("1-0-1");
    expect(result?.text).toContain("1 tablet at night");
    expect(result?.text).not.toContain("Montair LC");
  });

  it("strictly refuses taking two pills at night in English and cites the written dose", () => {
    const result = answerTimeOfDay("May I take two pills of Telma 40 at night?", RX, "en-IN");
    expect(result).not.toBeNull();
    expect(result?.kind).toBe("refusal");
    expect(result?.text).toContain("No, do not take more than 1 tablet");
    expect(result?.text).toContain("Telma 40");
    expect(result?.text).toContain("1-0-1");
  });

  it("strictly refuses taking two pills at night in Banglish", () => {
    const result = answerTimeOfDay("Telma 40 raater belay 2 ta nite pari?", RX, "bn-IN");
    expect(result).not.toBeNull();
    expect(result?.kind).toBe("refusal");
    expect(result?.text).toContain("Telma 40");
    expect(result?.text).toContain("1-0-1");
    expect(result?.text).toContain("না,");
  });

  it("never guesses night dose when boxes are missing (BD only)", () => {
    const result = answerTimeOfDay("How many pills of Aspirin should I take at night?", [makeMedicine("Aspirin", "75 mg", null, "BD")], "en-IN");
    expect(result).not.toBeNull();
    expect(result?.text).toContain("unclear");
    expect(result?.text).not.toContain("1 tablet at night");
  });
});
