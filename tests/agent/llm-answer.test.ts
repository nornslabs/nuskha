import { beforeEach, describe, expect, test, vi } from "vitest";
import { answerWithAgent } from "@/lib/agent/answer";
import { fakes } from "@/lib/fakes";
import { METFORMIN, PANTOPRAZOLE } from "./asking";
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

  test("answers empty noon slot deterministically in Bengali without calling the LLM", async () => {
    vi.stubEnv("NUSKHA_LLM_DIRECT", "1");

    const romanized = await answerWithAgent({
      question: "dupure ki khabo?",
      language: "bn-IN",
      medicines: [METFORMIN, PANTOPRAZOLE],
      person: "Mom",
      scan: null,
      userId: null,
    });
    const native = await answerWithAgent({
      question: "আচ্ছা, দুপুরে কোনটা খাবো?",
      language: "bn-IN",
      medicines: [METFORMIN, PANTOPRAZOLE],
      person: "Mom",
      scan: null,
      userId: null,
    });

    for (const result of [romanized, native]) {
      expect(result?.kind).toBe("answer");
      expect(result?.text).toContain("এই প্রেসক্রিপশনে দুপুরের জন্য কোনো ওষুধ নির্ধারিত নেই");
      expect(result?.text).not.toContain("Metformin");
      expect(result?.text).not.toContain("Pantoprazole");
    }
    expect(chats()).toHaveLength(0);
  });

  test("answers matching morning and night slots deterministically with only scheduled medicines", async () => {
    vi.stubEnv("NUSKHA_LLM_DIRECT", "1");

    const night = await answerWithAgent({
      question: "What should I take at night?",
      language: "en-IN",
      medicines: [METFORMIN, PANTOPRAZOLE],
      person: "Mom",
      scan: null,
      userId: null,
    });
    const morning = await answerWithAgent({
      question: "What should I take in the morning?",
      language: "en-IN",
      medicines: [METFORMIN, PANTOPRAZOLE],
      person: "Mom",
      scan: null,
      userId: null,
    });

    expect(night?.text).toContain("Metformin");
    expect(night?.text).not.toContain("Pantoprazole");
    expect(morning?.text).toContain("Metformin");
    expect(morning?.text).toContain("Pantoprazole");
    expect(chats()).toHaveLength(0);
  });

  test("still sends non-schedule time-of-day questions to the LLM with scheduleByTimeOfDay", async () => {
    vi.stubEnv("NUSKHA_LLM_DIRECT", "1");
    fakes.sarvamChatResponse(saying("Metformin can be taken as advised by your doctor."));

    await answerWithAgent({
      question: "What are the side effects of taking it at night?",
      language: "en-IN",
      medicines: [METFORMIN, PANTOPRAZOLE],
      person: "Mom",
      scan: null,
      userId: null,
    });

    const messages = chats()[0].messages;
    const systemPrompt = String(messages[0].content);
    const payload = JSON.parse(String(messages[1].content));

    expect(systemPrompt).toContain("scheduleByTimeOfDay");
    expect(systemPrompt).toContain("'1-0-1' means morning and night ONLY");
    expect(payload.scheduleByTimeOfDay).toEqual({
      morning: ["Metformin 500 mg", "Pantoprazole 500 mg"],
      noon: [],
      night: ["Metformin 500 mg"],
    });
    expect(payload.medicines[0]).toMatchObject({
      howOften: "2 times a day (morning, night)",
      timesOfDay: ["morning", "night"],
    });
  });
});
