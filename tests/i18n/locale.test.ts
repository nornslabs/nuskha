import { describe, expect, it } from "vitest";
import { TEXT } from "@/lib/text";
import { getText } from "@/lib/text/locale";

describe("UI localization (getText)", () => {
  it("returns English by default and for unsupported UI locales", () => {
    expect(getText()).toBe(TEXT);
    expect(getText(null)).toBe(TEXT);
    expect(getText("en-IN")).toBe(TEXT);
    expect(getText("bn-IN")).toBe(TEXT);
  });

  it("returns Hindi UI chrome for hi-IN with working formatters and English fallback", () => {
    const t = getText("hi-IN");
    expect(t.appName).toBe("नुस्खा");
    expect(t.settings.title).toBe("सेटिंग्स");
    expect(t.care.tabs.schedule).toBe("समय-सारणी");
    expect(t.medicines.count(1)).toBe("1 दवा");
    expect(t.medicines.count(3)).toBe("3 दवाइयाँ");
    // Un-overridden keys fall back cleanly to English.
    expect(t.chat.credit).toBe(TEXT.chat.credit);
  });

  it("returns Tamil UI chrome for ta-IN with working formatters and English fallback", () => {
    const t = getText("ta-IN");
    expect(t.appName).toBe("நுஸ்கா");
    expect(t.settings.title).toBe("அமைப்புகள்");
    expect(t.care.tabs.family).toBe("குடும்பம்");
    expect(t.medicines.count(1)).toBe("1 மருந்து");
    expect(t.medicines.count(2)).toBe("2 மருந்துகள்");
    expect(t.chat.credit).toBe(TEXT.chat.credit);
  });
});
