import { rm } from "node:fs/promises";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { runAgentEvaluation } from "@/eval/agent/command";
import { saying, scriptSarvam, setUpEvaluation, type Turn } from "./scripted-sarvam";

let evaluation: Awaited<ReturnType<typeof setUpEvaluation>>;
let turns: Turn[];
beforeEach(async () => {
  evaluation = await setUpEvaluation();
  turns = [];
  scriptSarvam((turn) => {
    turns.push(turn);
    return saying("No call.");
  });
});
afterEach(async () => {
  vi.useRealTimers();
  await rm(evaluation.dir, { recursive: true, force: true });
});

test("compares the models' choice of tool with the settings given", async () => {
  const report = await runAgentEvaluation(["tools", "required", "2048"]);

  expect(report).toContain("| sarvam-105b-conversations, reasoning off, tools required, 2048 tokens | all | 90 |");
  expect(await evaluation.readRaw("tool-choice-required-2048.json")).toHaveLength(270);
});

test("times the model and settings given, as often as asked", async () => {
  const report = await runAgentEvaluation(["timing", "sarvam-105b-conversations", "off", "auto", "4096", "2"]);

  expect(report).toContain("| Agent (sarvam-105b-conversations, reasoning off, tools auto, 4096 tokens) | all | 0 | 12 |");
  const asked = turns.filter(({ from }) => from === "agent");
  expect(asked).toHaveLength(12);
  expect(asked[0]).toMatchObject({ model: "sarvam-105b-conversations", reasoning: null });
});

test.each([
  ["no command", []],
  ["an unknown command", ["speed"]],
  ["an unknown tool choice", ["tools", "maybe", "4096"]],
  ["no token limit", ["tools", "auto"]],
  ["a token limit that is not a count", ["tools", "auto", "4k"]],
  ["an unknown model", ["timing", "sarvam-1", "low", "auto", "4096", "5"]],
  ["an unknown reasoning setting", ["timing", "sarvam-105b", "high", "auto", "4096", "5"]],
  ["no repeats", ["timing", "sarvam-105b", "low", "auto", "4096"]],
  ["zero repeats", ["timing", "sarvam-105b", "low", "auto", "4096", "0"]],
])("shows how to use it when given %s, and asks nothing", async (_, args) => {
  await expect(runAgentEvaluation(args)).rejects.toThrow("Usage: pnpm eval:agent tools");
  expect(turns).toEqual([]);
});

test("names the missing key before calling anything", async () => {
  vi.stubEnv("SARVAM_API_KEY", "");

  await expect(runAgentEvaluation(["tools", "auto", "4096"])).rejects.toThrow("SARVAM_API_KEY is not set");
  expect(turns).toEqual([]);
});
