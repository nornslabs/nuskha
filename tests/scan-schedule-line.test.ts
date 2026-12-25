import { describe, expect, test } from "vitest";
import { medicinesFromExtraction } from "@/lib/scan/medicine";

describe("a schedule written under the medicine's line", () => {
  const read = (original_line: string) => medicinesFromExtraction({
    result: { medicines: [{ name: "Telma 40", frequency: "1-0-1", original_line }] },
    annotations: { medicines: [{ name: { confidence: 1 }, frequency: { confidence: 0.93 }, original_line: { confidence: 0.29 } }] },
  })[0];

  test("is understood from the frequency the reader returned", () => {
    expect(read("Tab Telma 40 40 mg").boxes).toEqual({ value: [1, 0, 1], state: "ok" });
  });

  test("is still not counted when the line says it is not daily", () => {
    expect(read("Tab Telma 40 weekly").boxes.value).toBeNull();
  });
});
