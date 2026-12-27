// A stand-in for the planned agent (A5), only to time it. The real one belongs in lib/agent/.
import { askCopy } from "@/lib/answer/copy";
import { speechText } from "@/lib/explain/speech";
import { attempt } from "@/lib/sarvam/attempt";
import { speak } from "@/lib/sarvam/calls";
import type { ChatRequest, SpeakRequest } from "@/lib/services/types";
import { VOICE_BY_LANGUAGE } from "@/lib/voices";
import { askModel, type Setup } from "./ask-model";
import { parseToolReply } from "./parse";
import { firstMessages } from "./prompt";
import type { EvalLanguage } from "./questions";
import type { AgentReply, ToolName } from "./tools";

const MAX_TOOL_CALLS = 4;

/** Canned: openFDA is not called, so its time is not measured. */
const LOOKUP_RESULT = {
  found: true,
  medicine: "Metformin",
  source: "openFDA label",
  uses: "An addition to diet and exercise to improve blood sugar control in adults and children with type 2 diabetes.",
  commonSideEffects: "Diarrhea, nausea, vomiting, gas, stomach pain, indigestion, weakness and headache.",
  food: "Take with meals to lessen stomach upset.",
  patientInformation: "Tell your doctor if you have kidney or liver problems, or drink alcohol often.",
};

export type AgentAnswer = { text: string; audio: string | null; tools: ToolName[]; action: string | null };

const spokenText = ({ parts }: AgentReply, language: EvalLanguage) =>
  parts.map(({ text }) => text.trim()).filter(Boolean).join(" ") || askCopy(language).refusal;

/** The same request as `includeSpeech` in the V1 answer code, which is private. */
async function say(text: string, language: EvalLanguage): Promise<string | null> {
  const output = await speak({
    text: speechText(text),
    language_code: language,
    speaker: VOICE_BY_LANGUAGE[language] as SpeakRequest["speaker"],
    pace: 1,
    output_audio_codec: "wav",
  });
  return output.audios[0] ?? null;
}

export async function answerWithAgent(question: string, language: EvalLanguage, setup: Setup): Promise<AgentAnswer> {
  let messages: ChatRequest["messages"] = firstMessages(question, language);
  let tools: ToolName[] = [];
  while (tools.length < MAX_TOOL_CALLS) {
    // The retries V1 has, so both paths wait the same way when Sarvam is down.
    const response = await attempt("agent", () => askModel(setup, messages));
    const parsed = parseToolReply(response);
    if (parsed.kind !== "called") throw new Error(`the model's call was ${parsed.kind}`);
    tools = [...tools, parsed.tool];
    if (parsed.tool === "reply") {
      const reply = parsed.input as AgentReply;
      const text = spokenText(reply, language);
      return { text, audio: await say(text, language), tools, action: reply.action };
    }
    if (parsed.tool !== "lookup_medicine") throw new Error(`the model called ${parsed.tool}`);
    const call = response.choices[0].message.tool_calls![0];
    messages = [
      ...messages,
      { role: "assistant", tool_calls: [call] },
      { role: "tool", tool_call_id: call.id, content: JSON.stringify(LOOKUP_RESULT) },
    ];
  }
  throw new Error("no reply within the tool limit");
}
