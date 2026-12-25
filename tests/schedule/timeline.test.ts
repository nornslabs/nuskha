import { describe, expect, it } from "vitest";
import { buildDoseTimeline } from "@/lib/schedule/timeline";
import { aMedicine } from "../contract/records";

describe("buildDoseTimeline (#111)", () => {
  it("schedules written boxes and bedtime, and computes next dose", () => {
    const telma = {
      ...aMedicine("Telma 40"),
      frequency: { value: "0-0-1", state: "ok" as const },
      boxes: { value: [0, 0, 1] as [number, number, number], state: "ok" as const },
      foodTiming: { value: "After food", state: "ok" as const },
    };
    const pan = {
      ...aMedicine("Pan 40"),
      boxes: { value: [1, 0, 0] as [number, number, number], state: "ok" as const },
      frequency: { value: "1-0-0", state: "ok" as const },
      foodTiming: { value: "Before food", state: "ok" as const },
    };
    const amox = {
      ...aMedicine("Amox 500"),
      boxes: { value: null, state: "missing" as const },
      frequency: { value: "TDS", state: "ok" as const },
      foodTiming: { value: "After food", state: "ok" as const },
    };
    const zolfresh = {
      ...aMedicine("Zolfresh"),
      boxes: { value: null, state: "missing" as const },
      frequency: { value: "HS", state: "ok" as const },
    };

    const morningNow = new Date("2026-12-25T14:00:00");
    const timeline = buildDoseTimeline([telma, pan, amox, zolfresh], morningNow);

    expect(timeline.dailyTimes).toEqual(["07:30", "20:30", "21:30"]);
    // TDS says how often and not when, so no times are made up for it (R3.4).
    expect(timeline.confirmFirst).toEqual(["Amox 500"]);
    expect(timeline.nextDose?.time24).toBe("20:30");
    expect(timeline.nextDose?.summary).toContain("Next dose: 8:30 pm, after food, Telma 40");
  });

  it("excludes SOS / whenNeeded from daily slots", () => {
    const dolo = {
      ...aMedicine("Dolo 650"),
      frequency: { value: "SOS", state: "ok" as const },
      whenNeeded: { value: true, state: "ok" as const },
    };
    const timeline = buildDoseTimeline([dolo]);
    expect(timeline.slots).toEqual([]);
    expect(timeline.dailyTimes).toEqual([]);
    expect(timeline.asNeeded).toEqual(["Dolo 650"]);
  });

  it("flags check and missing fields as confirmFirst and never auto-schedules them (S1)", () => {
    const unclear = {
      ...aMedicine("Metformin"),
      frequency: { value: "1-0-1", state: "check" as const },
      boxes: { value: null, state: "missing" as const },
      timesPerDay: { value: null, state: "missing" as const },
    };
    const timeline = buildDoseTimeline([unclear]);
    expect(timeline.slots).toEqual([]);
    expect(timeline.confirmFirst).toEqual(["Metformin"]);
  });
});
