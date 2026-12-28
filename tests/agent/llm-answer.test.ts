import { beforeEach, describe, expect, test, vi } from "vitest";
import { answerWithAgent } from "@/lib/agent/answer";
import { fakeServices, fakes } from "@/lib/fakes";
import { resetFakeToolStore, upsertMedicinePurchase } from "@/lib/tools/store";
import { aPrescription } from "../contract/records";
import { medicine, METFORMIN, PANTOPRAZOLE } from "./asking";
import { chats, saying } from "./scripted";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  resetFakeToolStore();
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

  test("passes computed quantity to LLM for guests and includes bought/remaining when signed in", async () => {
    vi.stubEnv("NUSKHA_LLM_DIRECT", "1");
    const ascoril = medicine("Ascoril", [1, 0, 1], "After", 5);

    fakes.sarvamChatResponse(saying("You need 10 tablets of Ascoril."));
    await answerWithAgent({
      question: "How many Ascoril should I buy?",
      language: "en-IN",
      medicines: [ascoril],
      person: "Mom",
      scan: null,
      userId: null,
    });
    const guestPayload = JSON.parse(String(chats()[0].messages[1].content));
    expect(guestPayload.medicines[0].quantity).toMatchObject({
      dailyDoses: 2,
      days: 5,
      requiredQty: 10,
      unit: "tablets",
      boughtQty: null,
      remainingQty: null,
    });

    const userId = "00000000-0000-4000-8000-000000000010";
    const rx = aPrescription({ userId, medicines: [ascoril] });
    await fakeServices.database.savePrescription(rx);
    await upsertMedicinePurchase({
      userId,
      prescriptionId: rx.id,
      medicineKey: "ascoril",
      medicineName: "Ascoril",
      requiredQty: 10,
      quantity: 8,
      mode: "set",
      unit: "tablets",
    });

    fakes.sarvamChatResponse(saying("You bought 8 and have 2 left to buy."));
    await answerWithAgent({
      question: "How many Ascoril do I have left to buy?",
      language: "en-IN",
      medicines: [ascoril],
      person: "Mom",
      scan: { id: rx.id, conversationId: rx.conversationId ?? null },
      userId,
    });
    const userPayload = JSON.parse(String(chats()[1].messages[1].content));
    expect(userPayload.medicines[0].quantity).toMatchObject({
      requiredQty: 10,
      boughtQty: 8,
      remainingQty: 2,
      unit: "tablets",
    });
  });
});
