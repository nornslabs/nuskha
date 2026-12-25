import { describe, expect, test } from "vitest";
import { normalise } from "@/lib/normalise";

describe("common ways of writing how often", () => {
  test.each([
    "1 - 0 - 1", "1-0-1, after food", "1+0+1", "(1-0-1)", "1–0–1", "१-०-१", "௧-௦-௧", "1-0-1.",
  ])("reads %s as morning and night", (written) => {
    expect(normalise(`Tab X ${written}`)).toMatchObject({ boxes: [1, 0, 1], timesPerDay: 2, check: false });
  });

  test.each<[string, number]>([
    ["B.D.", 2], ["T.D.S", 3], ["1OD", 1], ["1BD", 2], ["daily", 1], ["1 tab daily", 1], ["2 times daily", 2], ["3 times a day", 3],
    ["thrice daily", 3], ["every 8 hours", 3], ["q12h", 2], ["6 hourly", 4],
  ])("reads %s as %i times a day", (written, times) => {
    expect(normalise(`Tab X ${written}`)).toMatchObject({ timesPerDay: times, check: false });
  });

  test.each([
    "OD alternate days", "1 tab weekly", "every other day", "every 5 hours", "2 tablets daily", "101", "सुबह शाम",
  ])("does not guess at %s", (written) => {
    expect(normalise(`Tab X ${written}`).check).toBe(true);
  });
});
