import { vi } from "vitest";
import { fakeServices, fakes } from "@/lib/fakes";

type ToolCall = [name: string, input: unknown];

/** A model reply that calls these tools. A string input is sent as it is, valid JSON or not. */
export const calling = (...calls: ToolCall[]) => ({
  choices: [{
    finish_reason: "tool_calls",
    message: {
      role: "assistant",
      content: null,
      tool_calls: calls.map(([name, input], index) => ({
        id: `call-${index}`,
        type: "function",
        function: { name, arguments: typeof input === "string" ? input : JSON.stringify(input) },
      })),
    },
  }],
});

type Part = { source: string; text: string; medicineIndexes: number[] };

export const replying = (action: string, parts: Part[] = []) => calling(["reply", { action, parts }]);
export const fromPaper = (text: string, ...medicineIndexes: number[]): Part => ({ source: "prescription", text, medicineIndexes });
export const general = (text = ""): Part => ({ source: "general", text, medicineIndexes: [] });

/** A reply with no tool call. V1's own model reply is one of these. */
export const saying = (content: string | null, finish_reason = "stop") => ({
  choices: [{ finish_reason, message: { role: "assistant", content } }],
});

type Sent = {
  model: string;
  tools?: { function: { name: string; parameters: unknown } }[];
  messages: { role: string; content?: string; tool_calls?: { id: string }[]; tool_call_id?: string }[];
};

/** The requests made to the chat model, oldest first. */
export const chats = () =>
  fakes.sarvamCalls().filter(({ operation }) => operation === "chat").map(({ request }) => request as Sent);

/** Everything written to the logs. */
export function watchLogs(): () => string {
  const spies = (["info", "warn", "error", "log"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => {}));
  return () => spies.flatMap((spy) => spy.mock.calls.flat()).map(String).join("\n");
}

/** The model takes this long over each reply. */
export function slowModel(ms: number) {
  const reply = fakeServices.sarvam.chat;
  return vi.spyOn(fakeServices.sarvam, "chat").mockImplementation(async (request, options) => {
    const response = await reply(request, options);
    await new Promise((resolve) => setTimeout(resolve, ms));
    return response;
  });
}
