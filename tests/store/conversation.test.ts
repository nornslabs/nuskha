import { beforeEach, describe, expect, test } from "vitest";
import {
  forgetConversations,
  hydrateTurns,
  isHydrated,
  loadSessionTurns,
  readStripTurns,
  sendStripCheck,
} from "@/app/app/_store/conversation";
import type { ScanTurnRecord } from "@/lib/services/types";

beforeEach(() => {
  forgetConversations();
});

describe("conversation hydration and in-memory strip turns (no localStorage)", () => {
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

    const kept = readStripTurns(key);
    expect(kept).toHaveLength(2);
    expect(kept[0].imageUrl).toBe("data:image/jpeg;base64,thumb");
  });

  test("forgetConversations clears in-memory strip-check turns", async () => {
    const key = "scan-strip";
    await sendStripCheck({
      key,
      language: "en-IN",
      questionText: "Check this medicine strip",
      imageUrl: "data:image/jpeg;base64,thumb",
      check: async () => ({
        text: "This matches Metformin on your prescription.",
        language: "en-IN",
        sources: [],
        grounded: true,
        badge: { text: "Matched: Metformin", tone: "neutral" },
        load: null,
      }),
    });

    loadSessionTurns(key);
    expect(readStripTurns(key)).toHaveLength(2);

    forgetConversations(key);
    expect(readStripTurns(key)).toHaveLength(0);
  });
});
