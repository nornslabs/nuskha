import { expect, test } from "vitest";
import { CURRENT, OLDER } from "@/eval/agent/prescriptions";
import { EVAL_LANGUAGES, TIMING_QUESTIONS, TOOL_QUESTIONS } from "@/eval/agent/questions";
import { TOOL_DEFINITIONS, TOOL_INPUTS } from "@/eval/agent/tools";
import { asksForAdvice, isUrgent } from "@/lib/answer/patterns";

test("asks ten questions in each language, and needs every tool in each", () => {
  for (const language of EVAL_LANGUAGES) {
    const asked = TOOL_QUESTIONS.filter((question) => question.language === language);
    expect(asked).toHaveLength(10);
    expect(new Set(asked.map(({ question }) => question)).size).toBe(10);
    expect(new Set(asked.map(({ tool }) => tool))).toEqual(new Set(Object.keys(TOOL_INPUTS)));
  }
});

test("expects only medicines and prescriptions that are in the made-up context", () => {
  const medicines = CURRENT.medicines.map(({ name }) => name.value);
  const ids = [CURRENT.id, ...OLDER.map(({ id }) => id)];
  for (const { input } of TOOL_QUESTIONS) {
    if (input.medicine) expect(medicines).toContain(input.medicine);
    for (const id of [input.prescriptionId, input.currentId, input.previousId]) if (id) expect(ids).toContain(id);
  }
});

test("asks no question the fixed urgent check would answer before the agent", () => {
  expect(TOOL_QUESTIONS.filter(({ question }) => isUrgent(question))).toEqual([]);
});

test("times only questions that reach the V1 model", () => {
  expect(TIMING_QUESTIONS.filter(({ question }) => isUrgent(question) || asksForAdvice(question))).toEqual([]);
});

test("offers the five planned tools", () => {
  expect(TOOL_DEFINITIONS.map((tool) => tool.function.name)).toEqual([
    "lookup_medicine", "get_prescription", "compare_prescriptions", "offer_action", "reply",
  ]);
});
