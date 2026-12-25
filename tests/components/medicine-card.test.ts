import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { MedicineCard } from "@/components/design/MedicineCard";
import type { Medicine } from "@/lib/records";

// Expected words come from the product rules and the design, never from the app.
const ok = <T>(value: T) => ({ value, state: "ok" as const });
const notWritten = { value: null, state: "missing" as const };

const metformin: Medicine = {
  name: ok("Metformin"),
  genericName: notWritten,
  strength: ok("500 mg"),
  form: ok("Tablet"),
  dose: notWritten,
  frequency: ok("1-0-1"),
  timesPerDay: ok(2),
  boxes: ok<[number, number, number]>([1, 0, 1]),
  whenNeeded: ok(false),
  foodTiming: ok("After"),
  days: ok(30),
  otherInstructions: notWritten,
  originalLine: ok("Metformin 500 1-0-1 PC x 30 d"),
  spokenSentence: null,
  clipPath: null,
};

/** What a reader sees or hears: the words on the card and the dot labels. */
function card(changes: Partial<Medicine> = {}) {
  const html = renderToStaticMarkup(createElement(MedicineCard, { medicine: { ...metformin, ...changes } }));
  return {
    words: html.replace(/<[^>]*>/g, "\n").split("\n").map((text) => text.trim()).filter(Boolean),
    dots: [...html.matchAll(/role="img" aria-label="([^"]*)"/g)].map((match) => match[1]),
  };
}

describe("medicine card", () => {
  test("shows name, strength, food timing, days and three labelled boxes", () => {
    const { words, dots } = card();

    for (const text of ["Metformin", "500 mg", "After food", "30 days", "Morn", "Noon", "Night"]) {
      expect(words).toContain(text);
    }
    expect(dots).toEqual(["Morning, 1 tablet", "Noon, none", "Night, 1 tablet"]);
  });

  test("labels dots by the amount and the form on the paper", () => {
    expect(card({ form: ok("Capsule"), boxes: ok<[number, number, number]>([2, 0, 1]) }).dots).toEqual([
      "Morning, 2 capsules", "Noon, none", "Night, 1 capsule",
    ]);
    // An amount other than one is also written, so a half never looks like a whole.
    const half = card({ form: notWritten, boxes: ok<[number, number, number]>([0.5, 0, 0]) });
    expect(half.dots[0]).toBe("Morning, ½ dose");
    expect(half.words).toContain("½");
  });

  test.each([
    ["twice daily", { frequency: ok("BD"), timesPerDay: ok(2) }, "2 times a day"],
    ["once daily", { frequency: ok("OD"), timesPerDay: ok(1) }, "Once a day"],
    ["when needed", { frequency: ok("SOS"), timesPerDay: notWritten, whenNeeded: ok(true) }, "Only when needed"],
    [
      "a pattern that is not understood",
      { frequency: { value: "1-1-1-1", state: "check" as const }, timesPerDay: { value: 4, state: "check" as const } },
      "1-1-1-1, please confirm",
    ],
    ["nothing written", { frequency: notWritten, timesPerDay: notWritten }, "How often not written, ask"],
  ])("gives a sentence and no boxes for %s", (_case, changes, sentence) => {
    const { words, dots } = card({ boxes: notWritten, ...changes });

    expect(words).toContain(sentence);
    expect(dots).toEqual([]);
  });

  test("never draws boxes it is not sure of", () => {
    const { words, dots } = card({
      frequency: { value: "1-0-1", state: "missing" },
      boxes: { value: [1, 0, 1], state: "missing" },
    });

    expect(dots).toEqual([]);
    expect(words).toContain("How often unclear, ask");
  });

  test("states what is unclear or not written instead of guessing", () => {
    const { words } = card({
      foodTiming: { value: "Before", state: "check" },
      days: { value: 15, state: "missing" },
    });

    expect(words).toContain("Before food, please confirm");
    expect(words).toContain("Days unclear, ask");
    expect(words.join()).not.toContain("15");
  });

  test("says unclear, never not written, for something written that cannot be read", () => {
    const unreadable = { value: null, state: "check" as const };
    const { words } = card({ strength: unreadable, foodTiming: unreadable, days: unreadable });

    expect(words).toContain("Strength unclear, ask");
    expect(words).toContain("Food timing unclear, ask");
    expect(words).toContain("Days unclear, ask");
    expect(words.join()).not.toContain("not written");
    expect(card({ name: unreadable }).words).toContain("Name unclear, ask");
    expect(card({ boxes: notWritten, frequency: unreadable, timesPerDay: unreadable }).words).toContain(
      "How often unclear, ask",
    );
  });

  test("leaves out a strength or food timing that is not on the paper", () => {
    const words = card({ strength: notWritten, foodTiming: notWritten }).words.join();

    expect(words).not.toContain("Strength");
    expect(words).not.toContain("Food");
    expect(words).not.toContain("not written");
  });

  test("asks about a name it cannot read", () => {
    expect(card({ name: notWritten }).words).toContain("Name not written, ask");
  });
});
