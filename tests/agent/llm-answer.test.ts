import { beforeEach, describe, expect, test, vi } from "vitest";
import { answerWithAgent } from "@/lib/agent/answer";
import { fakes } from "@/lib/fakes";
import { METFORMIN } from "./asking";
import { chats, saying } from "./scripted";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
});

describe("direct LLM answer mode (NUSKHA_LLM_DIRECT=1)", () => {
  test("returns the model's natural answer in one fast turn", async () => {
    vi.stubEnv("NUSKHA_LLM_DIRECT", "1");
    fakes.sarvamChatResponse(
      saying("Metformin is commonly used to help control blood sugar in type 2 diabetes. Common side effects include nausea and diarrhea. Please confirm with your doctor or pharmacist."),
    );

    const result = await answerWithAgent({
      question: "What is Metformin used for?",
      language: "en-IN",
      medicines: [METFORMIN],
      person: "Mom",
      scan: null,
      userId: null,
    });

    expect(result).toMatchObject({
      kind: "answer",
      text: expect.stringContaining("Metformin is commonly used"),
    });
    expect(chats()).toHaveLength(1);
    expect(chats()[0]).toMatchObject({ model: "sarvam-105b-conversations" });
  });

  test("returns null if the model returns empty content", async () => {
    vi.stubEnv("NUSKHA_LLM_DIRECT", "1");
    fakes.sarvamChatResponse(saying("   "));

    const result = await answerWithAgent({
      question: "What is Metformin used for?",
      language: "en-IN",
      medicines: [METFORMIN],
      person: "Mom",
      scan: null,
      userId: null,
    });

    expect(result).toBeNull();
  });
});
