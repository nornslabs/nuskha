import { describe, expect, it } from "vitest";
import { courseEndDate } from "@/lib/schedule/refill";

describe("courseEndDate (#116)", () => {
  it("computes refill date when days.state === 'ok'", () => {
    const info = courseEndDate("2026-01-10T08:00:00.000Z", { value: 14, state: "ok" });
    expect(info).not.toBeNull();
    expect(info?.formattedDate).toBe("Jan 24");
    expect(info?.message).toBe("This course ends on Jan 24, refill after that.");
  });

  it("returns null when days.state is check or missing (S1)", () => {
    expect(courseEndDate("2026-01-10T08:00:00.000Z", { value: 14, state: "check" })).toBeNull();
    expect(courseEndDate("2026-01-10T08:00:00.000Z", { value: null, state: "missing" })).toBeNull();
  });
});
