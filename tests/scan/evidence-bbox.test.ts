import { describe, expect, it } from "vitest";
import { medicinesFromExtraction } from "@/lib/scan/medicine";

describe("Evidence bounding boxes (#113)", () => {
  it("extracts normalized [x1, y1, x2, y2] bbox from original_line annotation", () => {
    const medicines = medicinesFromExtraction({
      result: {
        medicines: [{ name: "Telma 40", original_line: "Tab Telma 40 0-0-1" }],
      },
      annotations: {
        medicines: [
          {
            original_line: { confidence: 0.95, bbox: [0.1, 0.25, 0.8, 0.35] },
          },
        ],
      },
    });
    expect(medicines[0]?.bbox).toEqual({ x: 0.1, y: 0.25, width: 0.7, height: 0.1 });
  });

  it("normalizes 0..1000 Document AI bounding_box coordinates and falls back to name", () => {
    const medicines = medicinesFromExtraction({
      result: {
        medicines: [{ name: "Dolo 650", original_line: "Tab Dolo 650 SOS" }],
      },
      annotations: {
        medicines: [
          {
            name: { confidence: 0.9, bounding_box: { x: 100, y: 400, width: 500, height: 80 } },
          },
        ],
      },
    });
    expect(medicines[0]?.bbox).toEqual({ x: 0.1, y: 0.4, width: 0.5, height: 0.08 });
  });

  it("returns null bbox when annotations have no box", () => {
    const medicines = medicinesFromExtraction({
      result: {
        medicines: [{ name: "Pan 40", original_line: "Tab Pan 40 OD" }],
      },
      annotations: {
        medicines: [{ original_line: { confidence: 0.9 } }],
      },
    });
    expect(medicines[0]?.bbox).toBeNull();
  });
});
