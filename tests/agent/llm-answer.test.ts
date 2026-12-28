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

  test("passes structured scheduleByTimeOfDay and plain timesOfDay so the model cannot misread 1-0-1", async () => {
    vi.stubEnv("NUSKHA_LLM_DIRECT", "1");
    fakes.sarvamChatResponse(saying("No medicine on this prescription is scheduled for noon."));

    await answerWithAgent({
      question: "dupure ki khabo?",
      language: "bn-IN",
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
    expect(payload.medicines[1]).toMatchObject({
      howOften: "once a day (morning)",
      timesOfDay: ["morning"],
    });
  });
});
