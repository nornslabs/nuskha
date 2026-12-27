import { beforeEach, expect, test, vi } from "vitest";
import { answerWithAgent } from "@/eval/agent/loop";
import { fakes } from "@/lib/fakes";

const setup = { model: "sarvam-105b", reasoning: "off", toolChoice: "auto", maxTokens: 4_096 } as const;
const calling = (name: string, input: unknown) => ({
  choices: [{ message: { tool_calls: [{ id: "call-1", type: "function", function: { name, arguments: JSON.stringify(input) } }] } }],
});
const reply = calling("reply", {
  action: "answer",
  parts: [{ source: "general", text: "It is commonly used for blood sugar.", medicineIndexes: [0] }],
});

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
});

test("looks the medicine up, then speaks the reply", async () => {
  fakes.sarvamChatResponse(calling("lookup_medicine", { medicine: "Metformin" }), reply);
  const answer = await answerWithAgent("What does Metformin do?", "en-IN", setup);
  expect(answer).toMatchObject({
    text: "It is commonly used for blood sugar.", tools: ["lookup_medicine", "reply"], action: "answer",
  });
  expect(answer.audio).toBeTruthy();
  const [, second] = fakes.sarvamCalls().filter(({ operation }) => operation === "chat");
  expect(JSON.stringify(second.request.messages)).toContain('"tool_call_id":"call-1"');
});

test("does not time a run whose call was malformed", async () => {
  fakes.sarvamChatResponse(calling("lookup_medicine", {}));
  await expect(answerWithAgent("What does Metformin do?", "en-IN", setup)).rejects.toThrow("malformed");
});
