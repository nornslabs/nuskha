// The five tools planned in section A6 of issue 189, for measuring only.
import { z } from "zod";

const replySchema = z.strictObject({
  action: z.enum(["answer", "consult", "clarify", "urgent", "off_topic"]),
  parts: z
    .array(
      z.strictObject({
        source: z.enum(["prescription", "general", "memory"]),
        text: z.string(),
        medicineIndexes: z.array(z.number()),
      }),
    )
    .max(3),
});

export const TOOL_INPUTS = {
  lookup_medicine: z.strictObject({
    medicine: z.string().min(1).describe("The medicine's name exactly as printed on the prescription"),
  }),
  get_prescription: z.strictObject({
    prescriptionId: z.string().min(1).describe("The id of one older prescription"),
  }),
  compare_prescriptions: z.strictObject({
    currentId: z.string().min(1).describe("The id of the newer prescription"),
    previousId: z.string().min(1).describe("The id of the older prescription"),
  }),
  offer_action: z.strictObject({
    action: z.enum(["send_to_family", "set_reminder"]),
  }),
  reply: replySchema,
} as const;

export type ToolName = keyof typeof TOOL_INPUTS;
/** A tool's name with the input that fits it. */
export const TOOL_CALL = z.discriminatedUnion("tool", [
  z.object({ tool: z.literal("lookup_medicine"), input: TOOL_INPUTS.lookup_medicine }),
  z.object({ tool: z.literal("get_prescription"), input: TOOL_INPUTS.get_prescription }),
  z.object({ tool: z.literal("compare_prescriptions"), input: TOOL_INPUTS.compare_prescriptions }),
  z.object({ tool: z.literal("offer_action"), input: TOOL_INPUTS.offer_action }),
  z.object({ tool: z.literal("reply"), input: TOOL_INPUTS.reply }),
]);
export type ToolCall = z.infer<typeof TOOL_CALL>;
export type AgentReply = z.infer<typeof replySchema>;

const DESCRIPTIONS: Record<ToolName, string> = {
  lookup_medicine:
    "General information about one medicine on this person's prescriptions: common uses, common side effects, food and patient information.",
  get_prescription:
    "Reads one older prescription for the same person in full: its medicines, doses, timings and days.",
  compare_prescriptions: "Lists what differs between two prescriptions for the same person.",
  offer_action:
    "Shows a button the person can tap, to send the prescription to family or to set a reminder. It does not send or set anything itself.",
  reply: "Gives the final answer to the person and ends the turn.",
};

function parameters(name: ToolName): Record<string, unknown> {
  return Object.fromEntries(Object.entries(z.toJSONSchema(TOOL_INPUTS[name])).filter(([key]) => key !== "$schema"));
}

export const TOOL_DEFINITIONS = (Object.keys(TOOL_INPUTS) as ToolName[]).map((name) => ({
  type: "function" as const,
  function: { name, description: DESCRIPTIONS[name], parameters: parameters(name) },
}));
