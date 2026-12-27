import { expect, test } from "vitest";
import { METFORMIN, SAMPLE_MEDICINES } from "@/app/_landing/sample";
import { TEXT } from "@/lib/text";

// The board and the boxes are drawn from the sample's numbers, and the paper and the
// meanings are written in lib/text/landing.ts. Both must say the same thing.

const TIMES_MEANING: Record<string, { meaning: string; short: string }> = {
  "1-0-0": { meaning: "One tablet in the morning", short: "Morning" },
  "1-0-1": { meaning: "One in the morning, one at night", short: "Morning and night" },
};

test.each(SAMPLE_MEDICINES)("$name takes the doses that its paper and meaning give", ({ doses, paper }) => {
  expect(paper.times.written).toBe(`${doses.morning}-${doses.noon}-${doses.night}`);
  expect(paper.times).toMatchObject(TIMES_MEANING[paper.times.written]);
});

test.each(SAMPLE_MEDICINES)("$name lasts the days that its paper and meaning give", ({ days, paper }) => {
  expect(paper.days).toEqual(
    days === null
      ? { written: "× ~~", meaning: "Not clear. Ask your pharmacist" }
      : { written: `× ${days} d`, meaning: `For ${days} days` },
  );
});

test.each(SAMPLE_MEDICINES)("$name has the food timing that its paper gives, or none (S1)", ({ food, paper }) => {
  const meant = { BF: "Before food", PC: "After food" }[paper.food?.written ?? ""] ?? null;
  expect(food).toBe(meant);
  expect(paper.food?.meaning ?? null).toBe(meant && `Take it ${meant.toLowerCase()}`);
});

test.each(SAMPLE_MEDICINES)("$name and its strength are the ones on its paper", ({ name, strength, paper }) => {
  expect(paper.name).toEqual({ written: `${name} ${strength.replace(" mg", "")}`, meaning: `${name}, ${strength}` });
});

test("the hero says Metformin's doses, food and days", () => {
  const { spoken, answer } = TEXT.landing.hero;

  expect(METFORMIN).toMatchObject({ doses: { morning: 1, noon: 0, night: 1 }, food: "After food", days: 30 });
  expect(spoken).toBe("Take one tablet in the morning and one at night, after food, for 30 days.");
  expect(answer).toBe("30 days.");
});
