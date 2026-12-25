import { beforeEach, describe, expect, test } from "vitest";
import {
  forgetConversations,
  hydrateTurns,
  isHydrated,
  loadSessionTurns,
  sendStripCheck,
} from "@/app/app/_store/conversation";
import type { ScanTurnRecord } from "@/lib/services/types";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => {
      data.delete(k);
    },
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage(),
    },
    configurable: true,
    writable: true,
  });
  forgetConversations();
});

describe("conversation hydration and refresh persistence", () => {
  test("hydrateTurns prepends DB turns without dropping live turns added before load completed", async () => {
    const key = "scan-race";
    await sendStripCheck({
      key,
      language: "en-IN",
      questionText: "Check this medicine strip",
      imageUrl: "data:image/jpeg;base64,thumb",
      check: async () => ({
        text: "This matches Telmisartan on your prescription.",
        language: "en-IN",
        sources: [],
        grounded: true,
        badge: { text: "Matched: Telmisartan", tone: "neutral" },
        load: null,
      }),
    });

    const dbRecords: ScanTurnRecord[] = [
      {
        id: "turn-1",
        scanId: key,
        createdAt: "2026-12-25T10:00:00.000Z",
        questionText: "When do I take Telmisartan?",
        answerText: "Take Telmisartan in the morning.",
        answerAudioUrl: null,
        grounded: true,
      },
    ];

    expect(isHydrated(key)).toBe(false);
    hydrateTurns(key, dbRecords, "en-IN");
    expect(isHydrated(key)).toBe(true);

    // Strip turns persisted in localStorage so images survive refresh and reopening
    const stored = globalThis.window.localStorage.getItem(`nuskha.session-turns.v1:${key}`);
    expect(stored).toBeTruthy();
    const parsed = JSON.parse(stored!) as Array<{ from: string; text: string; imageUrl?: string }>;
    expect(parsed).toHaveLength(2);
    expect(parsed[0].imageUrl).toBe("data:image/jpeg;base64,thumb");
  });

  test("loadSessionTurns restores strip-check turns from localStorage and clears on delete", async () => {
    const key = "scan-strip";
    globalThis.window.localStorage.setItem(
      `nuskha.session-turns.v1:${key}`,
      JSON.stringify([
        {
          from: "patient",
          text: "Check this medicine strip",
          language: "en-IN",
          imageUrl: "data:image/jpeg;base64,thumb",
          imageAlt: "Uploaded medicine strip",
        },
        {
          from: "nuskha",
          text: "This matches Metformin on your prescription.",
          language: "en-IN",
          grounded: true,
          badge: { text: "Matched: Metformin", tone: "neutral" },
        },
      ]),
    );

    loadSessionTurns(key);
    expect(globalThis.window.localStorage.getItem(`nuskha.session-turns.v1:${key}`)).toBeTruthy();

    forgetConversations(key);
    expect(globalThis.window.localStorage.getItem(`nuskha.session-turns.v1:${key}`)).toBeNull();
  });
});
