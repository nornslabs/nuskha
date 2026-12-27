// Tool for offering a screen button in the chat without performing any action (A6, R12.12).
import { z } from "zod";
import { offeredActionSchema, type OfferedAction } from "@/lib/records";
import type { AgentTool } from "./tools";

export type ActionState = {
  offeredAction: OfferedAction | null;
};

/** Creates the per-turn offer_action tool and state. Never sends, calls, deletes, or schedules anything. */
export function createActionTools(): { tools: AgentTool[]; state: ActionState } {
  const state: ActionState = { offeredAction: null };

  const offerActionTool: AgentTool = {
    name: "offer_action",
    description:
      "Shows a button in the chat so the patient can open the Send to family or Set a reminder screen. Never sends, calls, deletes, or schedules anything itself.",
    input: z.strictObject({ action: offeredActionSchema }),
    async run({ action }: { action: OfferedAction }) {
      state.offeredAction = action;
      return {
        status: "offered",
        action,
        note: "A button will be shown to the patient. Nothing has been sent or scheduled.",
      };
    },
  };

  return { tools: [offerActionTool], state };
}
