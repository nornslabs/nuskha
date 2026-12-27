import { rm } from "node:fs/promises";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { withOnlySarvamReal } from "@/eval/agent/services";
import { runTiming } from "@/eval/agent/timing";
import { fakeServices } from "@/lib/fakes";
import { fakeSarvam } from "@/lib/fakes/sarvam";
import { calling, callingRaw, saying, scriptSarvam, setUpEvaluation, type Turn } from "./scripted-sarvam";

const SETUP = { model: "sarvam-105b", reasoning: "low", toolChoice: "auto", maxTokens: 4_096 } as const;
const AGENT = "Agent (sarvam-105b, reasoning low, tools auto, 4096 tokens)";
const RAW_FILE = "timing-sarvam-105b-low-auto-4096.json";
const GENERAL: Record<string, string> = {
  "en-IN": "It is commonly used for blood sugar.",
  "hi-IN": "यह आम तौर पर शुगर के लिए दी जाती है।",
  "ta-IN": "இது பொதுவாக சர்க்கரை நோய்க்குப் பயன்படுகிறது.",
};
const AFTER_FOOD: Record<string, string> = {
  "en-IN": "Take Metformin after food.",
  "hi-IN": "इसे खाने के बाद लें।",
  "ta-IN": "இதை உணவுக்குப் பிறகு சாப்பிடுங்கள்.",
};
const V1_ANSWERS = ["When do I take Metformin?", "मेटफॉर्मिन कब लेनी है?", "மெட்ஃபார்மினை எப்போது சாப்பிட வேண்டும்?"];

let evaluation: Awaited<ReturnType<typeof setUpEvaluation>>;
beforeEach(async () => {
  evaluation = await setUpEvaluation();
});
afterEach(async () => {
  vi.useRealTimers();
  await rm(evaluation.dir, { recursive: true, force: true });
});

const run = (repeats = 1) => withOnlySarvamReal(() => runTiming(SETUP, repeats));

const lookup = calling("lookup_medicine", { medicine: "Metformin" });
const replying = (text: string) =>
  calling("reply", { action: "answer", parts: [{ source: "general", text, medicineIndexes: [0] }] });

function v1Reply({ question, language }: Turn) {
  const canAnswer = V1_ANSWERS.includes(question);
  return saying(JSON.stringify(
    canAnswer
      ? { action: "answer", answer: AFTER_FOOD[language], medicineIndexes: [0] }
      : { action: "refuse", answer: "", medicineIndexes: [] },
  ));
}

const wellBehaved = (turn: Turn) => {
  if (turn.from === "V1") return v1Reply(turn);
  return turn.lookedUp ? replying(GENERAL[turn.language]) : lookup;
};

test("times V1 and the agent, with one lookup, to the end of the spoken answer", async () => {
  scriptSarvam(wellBehaved);

  const report = await run(2);

  expect(report).toContain("| Path | Language | Finished | Failed | Median | Worst | Median, model calls | Median, speech | Over 12 s |");
  // A request to the model takes 0.4 s and speech 0.5 s.
  expect(report).toContain("| V1 | en-IN | 4 | 0 | 0.9 s | 0.9 s | 0.4 s | 0.5 s | 0 |");
  expect(report).toContain("| V1, a question it answers | all | 6 | 0 | 0.9 s | 0.9 s | 0.4 s | 0.5 s | 0 |");
  expect(report).toContain(`| ${AGENT} | ta-IN | 4 | 0 | 1.3 s | 1.3 s | 0.8 s | 0.5 s | 0 |`);
  expect(report).toContain(`| ${AGENT} | all | 12 | 0 | 1.3 s | 1.3 s | 0.8 s | 0.5 s | 0 |`);
  expect(report).toContain("Answers not in the language asked for: 0");
  expect(report).toContain("- V1 | en-IN | does | refusal | 1 model calls | 2 runs");
  expect(report).toContain("- V1, a question it answers | hi-IN | when | answer | 1 model calls | 2 runs");
  expect(report).toContain(`- ${AGENT} | en-IN | does | lookup_medicine > reply (answer) | 2 model calls | 2 runs`);

  const raw = await evaluation.readRaw(RAW_FILE);
  expect(raw).toHaveLength(30);
  expect(raw[1]).toMatchObject({ path: AGENT, text: GENERAL["en-IN"], inLanguage: true });
});

test("counts a run with no spoken answer as failed, beside the times of the others", async () => {
  scriptSarvam((turn) => {
    if (turn.from === "V1") return v1Reply(turn);
    if (turn.language === "ta-IN") throw new Error("Sarvam is down");
    if (turn.question === "What does Metformin do?") return callingRaw("lookup_medicine", "{}");
    if (turn.language === "hi-IN") return turn.lookedUp ? replying(GENERAL["en-IN"]) : lookup;
    return wellBehaved(turn);
  });

  const report = await run();

  expect(report).toContain(`| ${AGENT} | en-IN | 1 | 1 | 1.3 s |`);
  expect(report).toContain(`| ${AGENT} | ta-IN | 0 | 2 | none | none | none | none | 0 |`);
  expect(report).toContain("| does | failed: the model's call was malformed | 1 model calls | 1 runs");
  expect(report).toContain("| does | failed: sarvam agent failed (Error) | 1 model calls | 1 runs");
  expect(report).toContain("Answers not in the language asked for: 2");
});

test.each([
  ["another tool", calling("get_prescription", { prescriptionId: "rx-august" }), "the model called get_prescription"],
  ["lookups without end", lookup, "no reply within the tool limit"],
])("counts an agent that makes %s as failed", async (_, reply, why) => {
  scriptSarvam((turn) => (turn.from === "V1" ? v1Reply(turn) : reply));

  const report = await run();

  expect(report).toContain(`| ${AGENT} | all | 0 | 6 |`);
  expect(report).toContain(`failed: ${why}`);
});

test("puts the shared services back afterwards, also when the work fails", async () => {
  let during: unknown;
  await withOnlySarvamReal(async () => {
    during = fakeServices.sarvam;
  });
  expect(during).not.toBe(fakeSarvam);
  expect(fakeServices.sarvam).toBe(fakeSarvam);
  expect(process.env.NUSKHA_FAKES).toBe("");

  await expect(withOnlySarvamReal(() => Promise.reject(new Error("stopped")))).rejects.toThrow("stopped");
  expect(fakeServices.sarvam).toBe(fakeSarvam);
  expect(process.env.NUSKHA_FAKES).toBe("");
});
