// V1 must never say a medicine is taken more or less often than the paper says (#211).
import { beforeEach, describe, expect, test, vi } from "vitest";
import { sayMedicines } from "@/lib/agent/paper";
import { speechText } from "@/lib/explain/speech";
import { fakes } from "@/lib/fakes";
import type { Language, Medicine } from "@/lib/records";
import { absent, ask, line, medicine, METFORMIN, METFORMIN_SAID, ok, PANTOPRAZOLE, PANTOPRAZOLE_SAID, seed } from "../agent/asking";
import { chats, saying } from "../agent/scripted";

const v1Says = (answer: string, ...medicineIndexes: number[]) =>
  saying(JSON.stringify({ action: "answer", answer, medicineIndexes }));

async function answered(medicines: Medicine[], text: string, language: Language = "en-IN") {
  const id = await seed({ language, medicines });
  fakes.sarvamChatResponse(v1Says(text, ...medicines.keys()));
  return ask(id, "?", { answerLanguage: language });
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "");
  fakes.reset();
});

const TIMES_A_DAY: Record<Language, { once: string[]; twice: string[] }> = {
  "en-IN": { once: ["once a day", "1 time a day", "one tablet a day", "once daily"], twice: ["twice a day", "2 times daily"] },
  "hi-IN": { once: ["दिन में एक बार", "रोज़ 1 बार", "दिन में एक गोली"], twice: ["दिन में दो बार", "दिन में 2 बार"] },
  "ta-IN": { once: ["ஒரு நாளைக்கு ஒரு முறை", "தினமும் ஒரு முறை"], twice: ["ஒரு நாளைக்கு இரண்டு முறை", "ஒரு நாளைக்கு 2 முறை"] },
  "bn-IN": { once: ["দিনে একবার", "দিনে 1 বার"], twice: ["দিনে দুইবার", "দিনে 2 বার"] },
  "mr-IN": { once: ["दिवसातून एकदा", "दिवसातून 1 वेळा"], twice: ["दिवसातून दोनदा", "दिवसातून 2 वेळा"] },
  "te-IN": { once: ["రోజుకు ఒకసారి", "రోజుకు 1 సారి"], twice: ["రోజుకు రెండు సార్లు", "రోజుకు 2 సార్లు"] },
  "kn-IN": { once: ["ದಿನಕ್ಕೆ ಒಮ್ಮೆ", "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ"], twice: ["ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ", "ದಿನಕ್ಕೆ 2 ಸಲ"] },
  "gu-IN": { once: ["દિવસમાં એક વાર", "દરરોજ 1 વખત"], twice: ["દિવસમાં બે વાર", "દિવસમાં 2 વખત"] },
  "pa-IN": { once: ["ਦਿਨ ਵਿੱਚ ਇੱਕ ਵਾਰ", "ਰੋਜ਼ 1 ਵਾਰ"], twice: ["ਦਿਨ ਵਿੱਚ ਦੋ ਵਾਰ", "ਦਿਨ ਵਿੱਚ 2 ਵਾਰੀ"] },
  "ml-IN": { once: ["ദിവസത്തിൽ ഒരു തവണ", "ദിവസവും ഒരു നേരം"], twice: ["ദിവസത്തിൽ രണ്ട് തവണ", "ദിവസം 2 പ്രാവശ്യം"] },
  "od-IN": { once: ["ଦିନକୁ ଥରେ", "ଦିନକୁ 1 ଥର"], twice: ["ଦିନକୁ ଦୁଇ ଥର", "ଦିନକୁ 2 ଥର"] },
};

describe.each(Object.entries(TIMES_A_DAY) as [Language, { once: string[]; twice: string[] }][])("in %s", (language, { once, twice }) => {
  test("'once a day' for 1-0-1 is replaced by what the paper says, and 'twice a day' is kept", async () => {
    for (const words of once) {
      expect(await answered([METFORMIN], `Metformin: ${words}.`, language), words)
        .toMatchObject({ kind: "answer", text: sayMedicines([METFORMIN], language), sources: [line(METFORMIN)] });
    }
    for (const words of twice) {
      expect(await answered([METFORMIN], `Metformin: ${words}.`, language), words)
        .toMatchObject({ kind: "answer", text: `Metformin: ${words}.` });
    }
  });
});

test("the voice says the corrected words", async () => {
  await answered([METFORMIN], "Take Metformin once a day.");

  const spoken = fakes.sarvamCalls().filter(({ operation }) => operation === "speak");
  expect(spoken).toHaveLength(1);
  expect(spoken[0].request).toMatchObject({ text: speechText(METFORMIN_SAID) });
});

test("V1 is corrected too when it answers for a failed agent", async () => {
  vi.stubEnv("NUSKHA_AGENT", "1");
  const id = await seed({ medicines: [METFORMIN] });
  for (const reply of [saying("hm"), saying("hm"), v1Says("Take Metformin once a day.", 0)]) fakes.sarvamChatResponse(reply);

  expect(await ask(id, "When do I take Metformin?")).toMatchObject({ kind: "answer", text: METFORMIN_SAID });
});

test("the model is told how often in plain words", async () => {
  await answered([METFORMIN, PANTOPRAZOLE], "Take Metformin twice a day.");

  const { medicines } = JSON.parse(chats()[0].messages[1].content!);
  expect(medicines.map(({ howOften }: { howOften: string }) => howOften)).toEqual(["2 times a day (morning, night)", "once a day (morning)"]);
});

test.each<[Language, string]>([
  ["en-IN", "Take 1 tablet of Metformin 500 mg daily after food for 30 days."],
  ["en-IN", "Take one dose of Metformin a day."],
  ["hi-IN", "मेटफॉर्मिन दिन में एक बार खाने के बाद लें।"],
  ["hi-IN", "Metformin रोज़ एक खुराक लें।"],
  ["ta-IN", "Metformin ஒரு நாளைக்கு 1 மாத்திரை."],
  ["bn-IN", "Metformin দিনে একটা খান।"],
  ["te-IN", "Metformin రోజుకు ఒకటి తీసుకోండి."],
])("a wrong count in other words is replaced, in %s: %s", async (language, text) => {
  expect(await answered([METFORMIN], text, language)).toMatchObject({ kind: "answer", text: sayMedicines([METFORMIN], language) });
});

const BOTH_SAID = `${METFORMIN_SAID} ${PANTOPRAZOLE_SAID}`;

test.each([
  "Take Metformin twice a day and Pantoprazole once a day.",
  "Take Metformin once in the morning and once at night. Take Pantoprazole once a day.",
  "Metformin is after food, twice a day. Pantoprazole is before food, once a day, in the morning.",
  "In the morning take Metformin and Pantoprazole. At night take Metformin.",
  "Take Metformin for 30 days and Pantoprazole for 15 days.",
])("a right answer about two medicines is kept: %s", async (text) => {
  expect(await answered([METFORMIN, PANTOPRAZOLE], text)).toMatchObject({ kind: "answer", text });
});

test.each([
  "Take Metformin once a day and Pantoprazole twice a day.",
  "Take Metformin and Pantoprazole once a day.",
  "Take both once a day.",
  "Metformin once a day in the morning, Pantoprazole once a day.",
  "Take one Metformin tablet daily and one Pantoprazole tablet daily.",
])("a wrong answer about two medicines is replaced: %s", async (text) => {
  expect(await answered([METFORMIN, PANTOPRAZOLE], text)).toMatchObject({ kind: "answer", text: BOTH_SAID });
});

const HALF = medicine("Thyronorm", [0.5, 0, 0.5], null, 30, { frequency: ok("1/2-0-1/2"), timesPerDay: ok(1) });
const DOUBLE = medicine("Calcium", [2, 0, 2], null, 30);
const BD = medicine("Aspirin", null, null, 30);
const WEEKLY = medicine("Alendronate", null, null, 30, { frequency: ok("once weekly"), timesPerDay: absent });

test.each<[string, Medicine, string, "kept" | "replaced"]>([
  ["half a tablet twice is not once", HALF, "Take Thyronorm once a day.", "replaced"],
  ["half a tablet twice is twice", HALF, "Take Thyronorm 2 times a day.", "replaced"],
  ["two tablets twice is not 4 times", DOUBLE, "Take Calcium 4 times a day.", "replaced"],
  ["two tablets twice is twice", DOUBLE, "Take Calcium twice a day.", "kept"],
  ["BD is not once", BD, "Take Aspirin once a day.", "replaced"],
  ["daily is not weekly", METFORMIN, "Take Metformin once a week.", "replaced"],
  ["weekly on the paper may be said", WEEKLY, "Take Alendronate once a week.", "kept"],
  ["one tablet each time is not one a day", METFORMIN, "Take 1 tablet of Metformin in the morning and 1 at night, daily.", "kept"],
])("%s", async (_case, one, text, outcome) => {
  expect(await answered([one], text)).toMatchObject({ kind: "answer", text: outcome === "kept" ? text : sayMedicines([one], "en-IN") });
});

test("a number the paper does not have is still refused", async () => {
  expect(await answered([METFORMIN], "Take 7 tablets of Metformin once a day.")).toMatchObject({ kind: "refusal" });
});
