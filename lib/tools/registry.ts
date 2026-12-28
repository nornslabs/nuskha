// Shared registry for the seven agentic tools: OpenAI/Sarvam tool definitions,
// the shared AGENT_TOOLS_PROMPT block, in-process dispatcher, and HTTP route handler.
import "server-only";
import { z } from "zod";
import type { ChatRequest } from "@/lib/services/types";
import { resolveToolContext, type ToolContext } from "./auth";
import {
  runBookLabTest,
  runCheckPrice,
  runEscalateEmergency,
  runLogReading,
  runRecordPurchase,
  runReportSideEffect,
  runRequestRefill,
  runSetReminderTime,
} from "./handlers";

export const AGENT_TOOLS_PROMPT = [
  "TOOLS",
  "You can do these things for the patient with a tool call. Read the result back. Never say it is done unless the tool returned ok true.",
  "- If the patient says they ran out of a medicine: request_refill.",
  "- If the patient says they bought a quantity of a medicine (e.g. 'I bought 8' or 'I bought 2 more'): record_purchase (use mode='add' for additional purchases, mode='set' for initial purchase or correction).",
  "- If they want the call at another time: set_reminder_time.",
  '- If they report a side effect: report_side_effect, then say "please contact your doctor".',
  "- If they want a blood test or a doctor visit: book_lab_test, confirm first.",
  "- If they ask the price of one medicine or the total cost of the prescription (in any language or Romanized script): call check_price for each relevant medicine (never refuse with 'not on your prescription'), read both indicative brand and generic prices, sum brand and generic totals separately for multi-medicine cost questions, note any medicine without a price as unavailable, and remind them to confirm actual prices with their pharmacist. Do not suggest switching to a generic.",
  "- If they give a BP or sugar reading: log_reading.",
  "- If they mention chest pain, breathlessness, bleeding or fainting: escalate_emergency immediately, say to go to hospital, and end the call.",
  "Never give advice, never change a dose, never diagnose.",
].join("\n");

export const TOOL_NAMES = [
  "request_refill",
  "record_purchase",
  "set_reminder_time",
  "report_side_effect",
  "book_lab_test",
  "check_price",
  "log_reading",
  "escalate_emergency",
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

const schemas = {
  request_refill: z.strictObject({
    medicine: z.string().trim().min(1).max(160),
    quantity: z.string().trim().max(64).optional(),
  }),
  record_purchase: z.strictObject({
    medicine: z.string().trim().min(1).max(160),
    quantity: z.number().finite().nonnegative().max(10_000),
    mode: z.enum(["set", "add"]).optional(),
  }),
  set_reminder_time: z.strictObject({
    time: z.string().trim().min(1).max(24),
  }),
  report_side_effect: z.strictObject({
    medicine: z.string().trim().min(1).max(160),
    symptom: z.string().trim().min(1).max(300),
  }),
  book_lab_test: z.strictObject({
    test: z.string().trim().min(1).max(160),
    date: z.string().trim().min(10).max(10),
    confirmed: z.boolean().optional(),
  }),
  check_price: z.strictObject({
    medicine: z.string().trim().min(1).max(160),
  }),
  log_reading: z.strictObject({
    kind: z.enum(["bp", "sugar"]),
    value: z.string().trim().min(1).max(64),
    taken_at: z.string().trim().max(64).optional(),
  }),
  escalate_emergency: z.strictObject({
    reason: z.string().trim().min(1).max(300),
  }),
} as const;

const descriptions: Record<ToolName, string> = {
  request_refill: "Record a refill request for a medicine that is on the user's latest prescription.",
  record_purchase: "Record how many units/doses of a prescribed medicine the user bought. Use mode='add' when they bought additional units, or mode='set' for an initial count or correction.",
  set_reminder_time: "Update the user's active daily reminder call time (24-hour HH:MM).",
  report_side_effect: "Log a reported side effect for any medicine and notify the family. Always tell the patient to contact their doctor.",
  book_lab_test: "Book a lab test for a date (YYYY-MM-DD). Confirm with the patient before setting confirmed=true.",
  check_price: "Look up indicative brand and generic prices (Jan Aushadhi / NPPA) for a medicine. For total-cost questions, call once per medicine on the prescription, sum brand and generic totals separately, and never give substitution advice.",
  log_reading: "Log a blood pressure (bp) or blood sugar (sugar) reading.",
  escalate_emergency: "Escalate an emergency immediately, notify family, and instruct the patient to go to the nearest hospital or call an ambulance.",
};

function paramsOf(schema: z.ZodType) {
  return Object.fromEntries(Object.entries(z.toJSONSchema(schema)).filter(([key]) => key !== "$schema"));
}

/** Tool definitions passed to `sarvam-105b-conversations`. Never include `user_id`. */
export const TOOL_DEFINITIONS: NonNullable<ChatRequest["tools"]> = TOOL_NAMES.map((name) => ({
  type: "function",
  function: {
    name,
    description: descriptions[name],
    parameters: paramsOf(schemas[name]),
  },
}));

/** Runs a tool in-process using server-resolved context. Strips/rejects unknown keys like user_id. */
export async function executeTool(
  name: string,
  rawArgs: unknown,
  ctx: ToolContext,
): Promise<Record<string, unknown>> {
  if (!(name in schemas)) {
    return { ok: false, reason: "unknown_tool" };
  }
  const toolName = name as ToolName;
  const cleanedArgs: Record<string, unknown> = {};
  if (rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)) {
    for (const [key, value] of Object.entries(rawArgs as Record<string, unknown>)) {
      if (value === null || value === undefined) continue;
      if (typeof value === "string" && value.trim() === "" && !["medicine", "time", "symptom", "test", "date", "kind", "value", "reason"].includes(key)) {
        continue;
      }
      cleanedArgs[key] = value;
    }
  }
  const parsed = schemas[toolName].safeParse(cleanedArgs);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".") || i.code).join(",");
    console.warn(`tools: invalid_arguments for ${toolName} (issues=${fields})`);
    return { ok: false, reason: "invalid_arguments" };
  }

  switch (toolName) {
    case "request_refill":
      return runRequestRefill(parsed.data as z.infer<typeof schemas.request_refill>, ctx);
    case "record_purchase":
      return runRecordPurchase(parsed.data as z.infer<typeof schemas.record_purchase>, ctx);
    case "set_reminder_time":
      return runSetReminderTime(parsed.data as z.infer<typeof schemas.set_reminder_time>, ctx);
    case "report_side_effect":
      return runReportSideEffect(parsed.data as z.infer<typeof schemas.report_side_effect>, ctx);
    case "book_lab_test":
      return runBookLabTest(parsed.data as z.infer<typeof schemas.book_lab_test>, ctx);
    case "check_price":
      return runCheckPrice(parsed.data as z.infer<typeof schemas.check_price>);
    case "log_reading":
      return runLogReading(parsed.data as z.infer<typeof schemas.log_reading>, ctx);
    case "escalate_emergency":
      return runEscalateEmergency(parsed.data as z.infer<typeof schemas.escalate_emergency>, ctx);
  }
}

/** Shared POST route handler for `app/api/tools/<name>/route.ts`. */
export async function handleToolRoute(name: ToolName, request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ ok: false, reason: "invalid_json" }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, reason: "invalid_json" }, { status: 400 });
  }

  const ctx = await resolveToolContext(request, body);
  if (!ctx) {
    return Response.json({ ok: false, reason: "unauthorized" }, { status: 401 });
  }

  // Strip server/transport fields so strict schemas never receive user_id or call_attempt_id.
  const toolArgs: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === "user_id" || key === "call_attempt_id" || key === "scan_id") continue;
    toolArgs[key] = value;
  }

  try {
    const result = await executeTool(name, toolArgs, ctx);
    const updated = typeof result.updated_reminders === "number" ? result.updated_reminders : "na";
    const reason = result.ok === false ? String(result.reason ?? "unknown") : "none";
    console.info(`tools: ${name} ok=${String(result.ok)} reason=${reason} channel=${ctx.channel} scan=${ctx.scanId?.slice(0, 8) ?? "none"} updated=${updated}`);
    return Response.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(`tool ${name}: failed`, error instanceof Error ? error.name : "unknown");
    return Response.json({ ok: false, reason: "unavailable" }, { status: 503 });
  }
}
