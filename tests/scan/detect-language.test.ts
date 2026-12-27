import { expect, test } from "vitest";
import { detectScriptLanguage } from "@/lib/scan/detect-language";

test("detects Indian scripts from prescription or question text", () => {
  expect(detectScriptLanguage("প্যারাসিটামল ৫০০ মিগ্রা কখন খাব?")).toBe("bn-IN");
  expect(detectScriptLanguage("डोलो 650 कब लेना है?")).toBe("hi-IN");
  expect(detectScriptLanguage("இந்த மாத்திரை எப்போது சாப்பிட வேண்டும்?")).toBe("ta-IN");
  expect(detectScriptLanguage("டோலோ 650")).toBe("ta-IN");
  expect(detectScriptLanguage("Tab Dolo 650 mg 1-0-1")).toBeNull();
});
