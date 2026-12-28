import { describe, expect, it } from "vitest";
import { TEXT } from "@/lib/text";
import { getText, UI_TEXT_BY_LANGUAGE } from "@/lib/text/locale";

const ALL_LANGUAGES = Object.keys(TEXT.app.languages);

describe("UI localization (getText)", () => {
  it("covers every language declared in TEXT.app.languages", () => {
    expect(Object.keys(UI_TEXT_BY_LANGUAGE).sort()).toEqual([...ALL_LANGUAGES].sort());
  });

  it("returns English by default and for unknown codes", () => {
    expect(getText()).toBe(TEXT);
    expect(getText(null)).toBe(TEXT);
    expect(getText("en-IN")).toBe(TEXT);
    expect(getText("fr-FR")).toBe(TEXT);
  });

  it.each(ALL_LANGUAGES.filter((code) => code !== "en-IN"))(
    "returns localized UI strings with working formatters and English fallback for %s",
    (code) => {
      const t = getText(code);
      expect(t.appName).not.toBe(TEXT.appName);
      expect(t.settings.title.length).toBeGreaterThan(0);
      expect(t.care.tabs.schedule.length).toBeGreaterThan(0);
      expect(t.medicines.count(1).length).toBeGreaterThan(0);
      expect(t.medicines.count(3).length).toBeGreaterThan(0);
      expect(t.chat.credit).toBe(TEXT.chat.credit);
    },
  );
});
