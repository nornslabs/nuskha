// What the agent may call. `reply` is the only tool the app has so far; it ends the loop.
import { z } from "zod";
import type { ChatRequest } from "@/lib/services/types";

const MAX_PARTS = 3;
/** Speech takes 2,500 characters; this leaves room for a fixed sentence at the end. */
const MAX_REPLY_CHARACTERS = 2_200;
const MAX_CITED = 25;

const replySchema = z
  .strictObject({
    action: z.enum(["answer", "consult", "clarify", "urgent", "off_topic"]),
    parts: z
      .array(
        z.strictObject({
          source: z.enum(["prescription", "general", "memory"]),
          text: z.string(),
          medicineIndexes: z.array(z.number().int().nonnegative()).max(MAX_CITED),
        }),
      )
      .max(MAX_PARTS),
  })
  .refine(({ action, parts }) => action !== "answer" || parts.length > 0, "an answer needs at least one part")
  .refine(({ parts }) => parts.reduce((total, { text }) => total + text.length, 0) <= MAX_REPLY_CHARACTERS, "too long");

export type AgentReply = z.infer<typeof replySchema>;
export type ReplyPart = AgentReply["parts"][number];

type ToolShape = { name: string; description: string; input: z.ZodType };

/** `run` is given input that fits `input`. What it returns goes to the model as JSON. */
export type AgentTool = ToolShape & { run(input: never): Promise<unknown> };

export const REPLY = {
  name: "reply",
  description: "Gives the final answer to the person and ends the turn.",
  input: replySchema,
} satisfies ToolShape;

export function definitionOf({ name, description, input }: ToolShape): NonNullable<ChatRequest["tools"]>[number] {
  const parameters = Object.fromEntries(Object.entries(z.toJSONSchema(input)).filter(([key]) => key !== "$schema"));
  return { type: "function", function: { name, description, parameters } };
}
