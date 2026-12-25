import { describe, expect, it } from "vitest";
import { runEval } from "../../eval/run-eval";

describe("20-prescription eval runner (#118)", () => {
  it("evaluates 20 prescriptions and gate cases and formats Markdown tables", async () => {
    const report = await runEval();
    expect(report.prescriptionCount).toBe(20);
    expect(report.fields).toHaveLength(5);
    expect(report.gate.total).toBe(8);
    expect(report.gate.precision).toBe("100.0%");
    expect(report.gate.recall).toBe("100.0%");
    expect(report.markdown).toContain("| `name` |");
    expect(report.markdown).toContain("| Precision | 100.0% |");
  });
});
