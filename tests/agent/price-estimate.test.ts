import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerPriceQuestion } from "@/lib/agent/price-estimate";
import type { Medicine } from "@/lib/records";

const makeMedicine = (name: string, strength: string, form = "tablet"): Medicine => ({
  name: { value: name, state: "ok" },
  genericName: { value: null, state: "missing" },
  strength: { value: strength, state: "ok" },
  form: { value: form, state: "ok" },
  dose: { value: "1", state: "ok" },
  frequency: { value: "1-0-1", state: "ok" },
  timesPerDay: { value: 2, state: "ok" },
  boxes: { value: [1, 0, 1], state: "ok" },
  whenNeeded: { value: false, state: "ok" },
  foodTiming: { value: "After", state: "ok" },
  days: { value: 5, state: "ok" },
  otherInstructions: { value: null, state: "missing" },
  originalLine: { value: `${name} ${strength} 1-0-1 x 5 days`, state: "ok" },
  spokenSentence: null,
  clipPath: null,
});

const RX: Medicine[] = [
  makeMedicine("Telma 40", "40 mg"),
  makeMedicine("Montair LC", "10 mg"),
  makeMedicine("UnknownMed", "5 mg"),
];

describe("answerPriceQuestion", () => {
  beforeEach(() => {
    vi.stubEnv("NUSKHA_FAKES", "1");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers Bengali total cost questions with brand and generic totals and lists unavailable medicines", async () => {
    const result = await answerPriceQuestion(
      "আচ্ছা, তাহলে আমার টোটাল খরচা কত হবে? এই ওষুধগুলো যদি আমি কিনতে যাই একবারে।",
      RX,
      "bn-IN",
    );
    expect(result).not.toBeNull();
    expect(result?.kind).toBe("answer");
    expect(result?.parts?.[0]?.source).toBe("general");
    expect(result?.text).toContain("Telma 40");
    expect(result?.text).toContain("Montair LC");
    expect(result?.text).toContain("₹220");
    expect(result?.text).toContain("₹210");
    expect(result?.text).toContain("₹430");
    expect(result?.text).toContain("₹60");
    expect(result?.text).toContain("UnknownMed");
  });

  it("scopes to a single named medicine when asked in English", async () => {
    const result = await answerPriceQuestion("What is the price of Telma 40?", RX, "en-IN");
    expect(result).not.toBeNull();
    expect(result?.text).toContain("Telma 40");
    expect(result?.text).toContain("₹220");
    expect(result?.text).toContain("₹28");
    expect(result?.text).not.toContain("Montair LC");
  });

  it("returns null for non-price questions", async () => {
    const result = await answerPriceQuestion("How many pills at night?", RX, "en-IN");
    expect(result).toBeNull();
  });
});
