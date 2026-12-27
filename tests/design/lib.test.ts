import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { classNames } from "@/lib/design/class-names";
import { doseLabel, doseUnit, formatAmount, shownBoxes } from "@/lib/design/medicine-lines";
import { useReducedMotion } from "@/lib/design/motion";
import { usePageHidden } from "@/lib/design/page-hidden";
import { setTextSize, TEXT_SIZES, useTextSize } from "@/lib/design/text-size";
import type { Medicine } from "@/lib/records";

const ok = <T>(value: T) => ({ value, state: "ok" as const });

test("joins only the class names that apply", () => {
  expect(classNames("a", false, undefined, "", "b")).toBe("a b");
});

describe("amounts and units", () => {
  test.each([[1, "1"], [2, "2"], [0.5, "½"], [1.5, "1½"], [0.25, "¼"], [2.75, "2¾"], [0.3, "0.3"]])(
    "writes %s as %s",
    (amount, written) => expect(formatAmount(amount)).toBe(written),
  );

  test.each([["Tab.", "tablet"], ["tablets", "tablet"], ["CAP", "capsule"], ["Syrup", "dose"]])(
    "names the form %s as %s",
    (form, unit) => expect(doseUnit({ form: ok(form) } as Medicine)).toBe(unit),
  );

  test.each([
    ["morning", 1, "tablet", "Morning, 1 tablet"],
    ["night", 2, "capsule", "Night, 2 capsules"],
    ["morning", 0.5, "tablet", "Morning, ½ tablet"],
    ["noon", 0, "dose", "Noon, none"],
  ] as const)("reads out %s with %s %s as %s", (time, amount, unit, label) =>
    expect(doseLabel(time, amount, unit)).toBe(label),
  );

  test("does not name a form it is not sure of", () => {
    expect(doseUnit({ form: { value: "Tablet", state: "check" } } as Medicine)).toBe("dose");
  });

  test("draws no boxes for a medicine taken only when needed", () => {
    const boxes = ok<[number, number, number]>([1, 0, 1]);
    expect(shownBoxes({ boxes, whenNeeded: ok(false) } as Medicine)).toEqual([1, 0, 1]);
    expect(shownBoxes({ boxes, whenNeeded: ok(true) } as Medicine)).toBeNull();
  });
});

// The server cannot know the phone's settings, so it renders these safe values.
test("renders on the server as still, visible and Medium", () => {
  function Probe() {
    const [size] = useTextSize();
    return `${useReducedMotion()} ${usePageHidden()} ${size}`;
  }
  expect(renderToStaticMarkup(createElement(Probe))).toBe("true false medium");
});

test("offers three text sizes and puts the choice on the page", () => {
  const dataset: Record<string, string> = {};
  vi.stubGlobal("document", { documentElement: { dataset } });

  expect(TEXT_SIZES).toEqual(["small", "medium", "large"]);
  setTextSize("large");
  expect(dataset.textSize).toBe("large");
});
