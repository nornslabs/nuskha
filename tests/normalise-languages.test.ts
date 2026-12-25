import { describe, expect, test } from "vitest";
import { EXPLANATION_COPY } from "@/lib/explain/copy";
import { fixedExplanation } from "@/lib/explain/fallback";
import { normalise } from "@/lib/normalise";
import { medicinesFromExtraction } from "@/lib/scan/medicine";
import { aMedicine } from "./contract/records";

describe("food timing and days written in an Indian language", () => {
  test.each<[string, "Before" | "After"]>([
    ["खाने के बाद", "After"], ["भोजन से पहले", "Before"],
    ["খাওয়ার পরে", "After"], ["খাবার আগে", "Before"],
    ["जेवणानंतर", "After"], ["जेवणापूर्वी", "Before"],
    ["உணவுக்குப் பின்", "After"], ["சாப்பிடுவதற்கு முன்", "Before"],
    ["భోజనం తర్వాత", "After"], ["భోజనానికి ముందు", "Before"],
    ["ಊಟದ ನಂತರ", "After"], ["ಊಟಕ್ಕೆ ಮೊದಲು", "Before"],
    ["જમ્યા પછી", "After"], ["જમ્યા પહેલાં", "Before"],
    ["ਖਾਣੇ ਤੋਂ ਬਾਅਦ", "After"], ["ਰੋਟੀ ਤੋਂ ਪਹਿਲਾਂ", "Before"],
    ["ഭക്ഷണശേഷം", "After"], ["ഭക്ഷണത്തിന് മുമ്പ്", "Before"],
    ["ଖାଇବା ପରେ", "After"], ["ଖାଇବା ପୂର୍ବରୁ", "Before"],
  ])("reads %s as %s", (written, timing) => {
    expect(normalise(`Tab X 1-0-1 ${written}`).foodTiming).toBe(timing);
  });

  test.each(Object.entries(EXPLANATION_COPY))("reads the words Nuskha itself says in %s", (_, copy) => {
    expect(normalise(copy.beforeFood).foodTiming).toBe("Before");
    expect(normalise(copy.afterFood).foodTiming).toBe("After");
  });

  test.each([
    "5 दिन", "৫ দিন", "5 दिवस", "5 நாட்கள்", "5 రోజులు", "5 ದಿನಗಳು", "5 દિવસ", "5 ਦਿਨ", "5 ദിവസം", "5 ଦିନ",
  ])("reads %s as five days", (written) => {
    expect(normalise(`Tab X 1-0-1 ${written}`).days).toBe(5);
  });

  test.each(["1 दिन में 2 बार", "১ দিনে ২ বার", "1 દિવસમાં 2 વાર"])("does not take %s as a duration", (written) => {
    expect(normalise(`Tab X ${written}`).days).toBeNull();
  });

  test("picks neither when both timings are written", () => {
    expect(normalise("Tab X খাওয়ার আগে খাওয়ার পরে").foodTiming).toBeNull();
  });

  test("tidies a Bengali line from the reader", () => {
    const [medicine] = medicinesFromExtraction({
      result: { medicines: [{ name: "Telma 40", frequency: "1-0-1", food_timing: "খাওয়ার পরে", days: "5 দিন", original_line: "Tab Telma 40 1-0-1 খাওয়ার পরে 5 দিন" }] },
    });
    expect(medicine.foodTiming.value).toBe("After");
    expect(medicine.days.value).toBe(5);
  });

  test("never speaks an unrecognised food timing as after food", () => {
    const medicine = { ...aMedicine("Aspirin"), foodTiming: { value: "with milk", state: "ok" as const } };
    const { sentence } = fixedExplanation([medicine], "en-IN").medicines[0];
    expect(sentence).toContain("with milk");
    expect(sentence).not.toContain("after food");
  });
});
