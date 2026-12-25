import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { ERROR_KINDS, ERROR_SPEECH, errorClipPath } from "@/lib/error-speech";
import type { Language } from "@/lib/records";
import { VOICE_BY_LANGUAGE } from "@/lib/voices";

const LANGUAGES = Object.keys(VOICE_BY_LANGUAGE) as Language[];
const inPublic = (path: string) => join(__dirname, "../../public", path);

const isMp3 = (bytes: Buffer) =>
  bytes.subarray(0, 3).toString() === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);

describe("error screen recordings (R3.16)", () => {
  test.each(LANGUAGES.flatMap((language) => ERROR_KINDS.map((kind) => [kind, language] as const)))(
    "%s has a recording in %s",
    (kind, language) => {
      const file = inPublic(errorClipPath(kind, language));
      expect(existsSync(file), `missing ${file}: run pnpm audio:errors`).toBe(true);
      const bytes = readFileSync(file);
      expect(isMp3(bytes)).toBe(true);
      // More than a second of speech, and small enough to keep in the repo.
      expect(bytes.length).toBeGreaterThan(4_000);
      expect(bytes.length).toBeLessThan(100_000);
    },
  );

  test("the recordings were made from the sentences as they are now", () => {
    const recorded = JSON.parse(readFileSync(inPublic("/audio/errors/recorded.json"), "utf8"));

    expect(recorded).toEqual(ERROR_SPEECH);
  });
});
