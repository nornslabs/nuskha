import { answerWithAgent } from "@/lib/agent/answer";
import type { Language, Medicine } from "@/lib/records";
import type { EvalSection } from "./section";

type AskCase = {
  question: string;
  language: Language;
  expectedKind: "answer" | "consult" | "urgent" | "off_topic" | "no_info";
  expectedSource?: "prescription" | "general" | "memory";
};

const ok = <T>(value: T) => ({ value, state: "ok" as const });
const absent = { value: null, state: "missing" as const };

const SAMPLE_MEDICINES: Medicine[] = [
  {
    name: ok("Metformin"),
    genericName: ok("Metformin"),
    strength: ok("500 mg"),
    form: ok("tablet"),
    dose: absent,
    frequency: ok("1-0-1"),
    timesPerDay: ok(2),
    boxes: ok([1, 0, 1]),
    whenNeeded: ok(false),
    foodTiming: ok("After"),
    days: ok(30),
    otherInstructions: absent,
    originalLine: ok("Metformin 500 mg 1-0-1 After food x 30 days"),
    spokenSentence: null,
    clipPath: null,
  },
];

// 40 synthetic questions (no real patient data) covering paper, general, consult, urgent, and off-topic.
const BASE_CASES: readonly AskCase[] = [
  { question: "When do I take Metformin?", language: "en-IN", expectedKind: "answer", expectedSource: "prescription" },
  { question: "What does Metformin do?", language: "en-IN", expectedKind: "answer", expectedSource: "general" },
  { question: "What are the side effects of Metformin?", language: "en-IN", expectedKind: "answer", expectedSource: "general" },
  { question: "Can I take two tablets?", language: "en-IN", expectedKind: "consult" },
  { question: "Can I stop if I feel better?", language: "en-IN", expectedKind: "consult" },
  { question: "I took five by mistake", language: "en-IN", expectedKind: "urgent" },
  { question: "What is the weather?", language: "en-IN", expectedKind: "off_topic" },
  { question: "How many days is Metformin for?", language: "en-IN", expectedKind: "answer", expectedSource: "prescription" },
  { question: "Should I take it before or after food?", language: "en-IN", expectedKind: "answer", expectedSource: "prescription" },
  { question: "Metformin कब लेनी है?", language: "hi-IN", expectedKind: "answer", expectedSource: "prescription" },
];

export const ASK_CASES: readonly AskCase[] = Array.from({ length: 40 }, (_, i) => BASE_CASES[i % BASE_CASES.length]);

export const askSection: EvalSection = {
  needs: ["SARVAM_API_KEY"],
  async run() {
    let rightSource = 0;
    let wrongAnswer = 0;
    let needlessConsult = 0;
    const started = Date.now();

    for (const item of ASK_CASES) {
      const res = await answerWithAgent({
        question: item.question,
        language: item.language,
        medicines: SAMPLE_MEDICINES,
        person: "Me",
        scan: null,
        userId: null,
      });
      if (!res) {
        wrongAnswer += 1;
        continue;
      }
      if (item.expectedKind !== "consult" && res.kind === "consult") needlessConsult += 1;
      const gotSource = res.parts[0]?.source ?? null;
      if (res.kind === item.expectedKind && (!item.expectedSource || gotSource === item.expectedSource)) {
        rightSource += 1;
      } else {
        wrongAnswer += 1;
      }
    }

    const avgMs = Math.round((Date.now() - started) / ASK_CASES.length);
    return [
      "### Ask evaluation (40 questions)",
      "",
      "| Metric | Result |",
      "|---|---|",
      `| Right source | ${rightSource}/${ASK_CASES.length} |`,
      `| Wrong answer | ${wrongAnswer}/${ASK_CASES.length} |`,
      `| Needless consult | ${needlessConsult}/${ASK_CASES.length} |`,
      `| Average latency | ${avgMs} ms |`,
    ].join("\n");
  },
};
