import { describe, expect, it } from "vitest";
import type { Medicine, SavedPrescription } from "@/lib/records";
import { buildCombinedDoseTimeline } from "@/lib/schedule/timeline";
import { aMedicine } from "../contract/records";

function makePrescription(
  id: string,
  person: string,
  medicines: Medicine[],
): Pick<SavedPrescription, "id" | "person" | "createdAt" | "medicines"> {
  return {
    id,
    person,
    createdAt: "2026-12-20T08:00:00.000Z",
    medicines,
  };
}

describe("buildCombinedDoseTimeline", () => {
  it("merges multiple prescriptions into morning and night slots with refill dates", () => {
    const timeline = buildCombinedDoseTimeline(
      [
        makePrescription("rx-1", "Mom", [
          {
            ...aMedicine("Metformin"),
            strength: { value: "500 mg", state: "ok" },
            frequency: { value: "1-0-1", state: "ok" },
            timesPerDay: { value: 2, state: "ok" },
            boxes: { value: [1, 0, 1], state: "ok" },
            foodTiming: { value: "After food", state: "ok" },
            days: { value: 10, state: "ok" },
          },
        ]),
        makePrescription("rx-2", "Dad", [
          {
            ...aMedicine("Pantoprazole"),
            strength: { value: "40 mg", state: "ok" },
            frequency: { value: "1-0-0", state: "ok" },
            timesPerDay: { value: 1, state: "ok" },
            boxes: { value: [1, 0, 0], state: "ok" },
            foodTiming: { value: "Before food", state: "ok" },
            days: { value: 5, state: "ok" },
          },
        ]),
      ],
      new Date("2026-12-28T06:00:00Z"),
    );

    expect(timeline.slots.map((s) => s.time24)).toEqual(["07:30", "08:30", "20:30"]);
    expect(timeline.slots[0].items[0]).toMatchObject({
      medicineName: "Pantoprazole",
      person: "Dad",
      foodTiming: "Before food",
      refillDate: "Dec 25",
    });
    expect(timeline.slots[1].items[0]).toMatchObject({
      medicineName: "Metformin",
      person: "Mom",
      refillDate: "Dec 30",
    });
  });

  it("places SOS medicines in asNeeded and unclear/timeless lines in confirmFirst", () => {
    const timeline = buildCombinedDoseTimeline([
      makePrescription("rx-3", "Me", [
        {
          ...aMedicine("Paracetamol"),
          frequency: { value: "SOS", state: "ok" },
          boxes: { value: null, state: "missing" },
          whenNeeded: { value: true, state: "ok" },
        },
        {
          ...aMedicine("Amoxicillin"),
          frequency: { value: "BD", state: "ok" },
          boxes: { value: null, state: "missing" },
          days: { value: null, state: "missing" },
        },
      ]),
    ]);

    expect(timeline.slots).toEqual([]);
    expect(timeline.asNeeded.map((i) => i.name)).toEqual(["Paracetamol"]);
    expect(timeline.confirmFirst.map((i) => i.name)).toEqual(["Amoxicillin"]);
  });
});
