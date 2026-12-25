import { describe, expect, test, vi } from "vitest";
import { explainMedicines } from "@/lib/explain/compose";
import { explain } from "@/lib/sarvam/calls";
import type { Medicine } from "@/lib/records";
import { aMedicine } from "./contract/records";

vi.mock("@/lib/sarvam/calls", () => ({ explain: vi.fn() }));

const warm = "Let us begin with Aspirin, after food, for 30 days.";
const unsure: Medicine = {
  ...aMedicine("Aspirin"),
  dose: { value: "1", state: "ok" },
  frequency: { value: "1-0-1", state: "check" },
  timesPerDay: { value: 2, state: "check" },
  boxes: { value: [1, 0, 1], state: "check" },
};

describe("how often, when it was not read with certainty", () => {
  test("says what was read and asks to confirm", async () => {
    vi.mocked(explain).mockResolvedValue({
      choices: [{ message: { content: JSON.stringify({ summary: "Here is your prescription.", medicines: [{ name: "Aspirin", sentence: warm }] }) } }],
    } as Awaited<ReturnType<typeof explain>>);

    const { medicines } = await explainMedicines([unsure], "en-IN");

    expect(medicines[0].sentence).toContain("It looks like your paper says: 1-0-1, but I am not certain.");
    expect(medicines[0].sentence).toContain("Please confirm with your pharmacist.");
    expect(medicines[0].sentence).not.toMatch(/unclear|not clear/i);
  });
});
