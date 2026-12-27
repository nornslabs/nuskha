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

/** The fields of an openFDA label the app may use, and those it may never pass on. */
export const FORBIDDEN_FIELDS = {
  dosage_and_administration: ["DOSAGE-TEXT Take 850 mg twice daily."],
  dosage_and_administration_table: ["DOSAGE-TABLE-TEXT 500 mg once a day"],
  dosage_forms_and_strengths: ["STRENGTHS-TEXT Tablets: 500 mg"],
  overdosage: ["OVERDOSE-TEXT 50 grams were taken."],
};

export const METFORMIN_LABEL = {
  id: "label-metformin",
  openfda: { generic_name: ["METFORMIN HYDROCHLORIDE"], substance_name: ["METFORMIN HYDROCHLORIDE"], route: ["ORAL"] },
  indications_and_usage: [
    "1 INDICATIONS & USAGE Metformin hydrochloride tablets are indicated as an adjunct to diet and exercise to improve glycemic control in adults with type 2 diabetes mellitus. Limitations of Use: Not for treatment of type 1 diabetes mellitus.",
  ],
  adverse_reactions: [
    "6 ADVERSE REACTIONS The most common adverse reactions are diarrhea, nausea/vomiting, flatulence, and headache. Weight gain was not reported. 141 patients received up to 2550 mg per day.",
  ],
  ...FORBIDDEN_FIELDS,
};

export const lookingUp = (...medicineIndexes: unknown[]) => calling(["lookup_medicine", { medicineIndexes }]);
/** What the model that reads a label picks out of it. */
export const picking = (uses: string[], sideEffects: string[] = []) => saying(JSON.stringify({ uses, sideEffects }));
export const generalAbout = (...medicineIndexes: number[]): Part => ({ source: "general", text: "", medicineIndexes });
