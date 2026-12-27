import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import * as check from "@/lib/agent/check";
import { askCopy } from "@/lib/answer/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import { languageSchema, type Language } from "@/lib/records";
import { ask, line, medicine, METFORMIN, METFORMIN_SAID, PANTOPRAZOLE_SAID, seed, USER } from "./asking";
import { calling, chats, fromPaper, general, replying, saying, slowModel, watchLogs } from "./scripted";

const v1Says = (answer: string, ...medicineIndexes: number[]) =>
  saying(JSON.stringify({ action: "answer", answer, medicineIndexes }));
const spoken = () =>
  fakes.sarvamCalls().filter(({ operation }) => operation === "speak").map(({ request }) => request.text);
/** The data the model was given with the question. */
const context = (at = 0) => JSON.parse(chats()[at].messages[1].content!);

let logs: () => string;
beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  logs = watchLogs();
});

describe("answers from the paper", () => {
  test("are labelled, with the line they rest on, and saved that way", async () => {
    const id = await seed();
    const text = "Take Metformin 2 times a day, in the morning and at night, after food.";
    fakes.sarvamChatResponse(replying("answer", [fromPaper(text, 0)]));

    const body = await ask(id, "When do I take Metformin?");

    const parts = [{ source: "prescription", text: METFORMIN_SAID, sources: [line(METFORMIN)] }];
    expect(body).toMatchObject({ kind: "answer", text: METFORMIN_SAID, sources: [line(METFORMIN)], parts, language: "en-IN" });
    expect(await fakeServices.database.listScanTurns(id)).toMatchObject([
      { id: body.turnId, answerText: METFORMIN_SAID, kind: "answer", parts, grounded: true },
    ]);
  });

  test("are spoken in the same words as they are written, all parts together", async () => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [
      fromPaper("Metformin is after food.", 0), fromPaper("Pantoprazole is before food.", 1),
    ]));

    const body = await ask(id, "Are they before food?");

    expect(body.text).toBe(`Your prescription has 2 medicines. ${METFORMIN_SAID} ${PANTOPRAZOLE_SAID}`);
    // Only how it is pronounced differs.
    expect(spoken()).toEqual([body.text.replaceAll(" mg", " milligram").replace(/[()]/g, "")]);
  });

  test("use the last 6 turns of the conversation, so a follow-up can be understood", async () => {
    const conversation = await fakeServices.database.createConversation(undefined, USER);
    const earlier = await seed({ conversationId: conversation.id });
    const id = await seed({ conversationId: conversation.id });
    for (let number = 1; number <= 8; number += 1) {
      await fakeServices.database.saveScanTurn({
        scanId: number === 3 ? earlier : id, userId: USER, questionText: `question ${number}`,
        answerText: `answer ${number}`, answerAudioUrl: null, grounded: true,
      });
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    fakes.sarvamChatResponse(replying("answer", [fromPaper("Take Pantoprazole once a day, in the morning.", 1)]));

    const body = await ask(id, "And the second one?");

    expect(body.text).toBe(PANTOPRAZOLE_SAID);
    expect(context()).toMatchObject({ question: "And the second one?", language: "en-IN", person: "Mom" });
    expect(context().recentTurns).toEqual([3, 4, 5, 6, 7, 8].map((number) => ({
      question: `question ${number}`, answer: `answer ${number}`, aboutThisPrescription: number !== 3,
    })));
  });

  test("tell the model how often in plain words, and nothing that could not be read", async () => {
    const id = await seed({
      medicines: [METFORMIN, medicine("Telma", [1, 0, 0], null, 5, { frequency: { value: "1-0-0", state: "check" }, boxes: { value: [1, 0, 0], state: "check" }, timesPerDay: { value: 1, state: "check" } })],
    });
    fakes.sarvamChatResponse(replying("off_topic"));

    await ask(id, "When do I take them?");

    const [metformin, telma] = context().medicines;
    expect(metformin).toMatchObject({ howOften: "2 times a day (morning, night)", timesOfDay: ["morning", "night"] });
    expect(telma).not.toHaveProperty("howOften");
    expect(JSON.stringify(telma)).not.toContain("1-0-0");
  });

  test("never take a dose from an old answer", async () => {
    const id = await seed();
    await fakeServices.database.saveScanTurn({
      scanId: id, userId: USER, questionText: "How long?", answerText: "Take Metformin for 90 days.", answerAudioUrl: null, grounded: true,
    });
    fakes.sarvamChatResponse(replying("answer", [fromPaper("Take Metformin for 90 days.", 0)]));

    expect(await ask(id, "How long did you say?")).toMatchObject({ kind: "refusal", text: askCopy("en-IN").refusal, sources: [] });
  });
});

describe("the check on each part", () => {
  const good = fromPaper("Metformin is written for 30 days.", 0);

  test.each([
    ["a number that is not on its lines", fromPaper("Pantoprazole is for 30 days.", 1)],
    ["a line that does not exist", fromPaper("Take the third one after food.", 7)],
    ["no line at all", fromPaper("Take it after food.")],
  ])("removes one with %s, and keeps the rest", async (_case, bad) => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [bad, good]));

    expect(await ask(id, "Tell me about them")).toMatchObject({ kind: "answer", text: METFORMIN_SAID, sources: [line(METFORMIN)] });
  });

  test("uses the fixed sentence when none is left", async () => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [fromPaper("Take 9 tablets.", 0)]));

    const body = await ask(id, "How do I take it?");

    expect(body).toMatchObject({ kind: "refusal", text: askCopy("en-IN").refusal, parts: [] });
    expect(spoken()).toEqual([askCopy("en-IN").refusal]);
  });

  test("answers a question that names a medicine from its line only", async () => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [fromPaper("It is for 15 days.", 1)]));

    expect(await ask(id, "How long is Metformin for?")).toMatchObject({ kind: "refusal" });
  });
});

test("with the agent off, V1's own words still pass, with no parts", async () => {
  vi.stubEnv("NUSKHA_AGENT", "");
  const id = await seed();
  fakes.sarvamChatResponse(v1Says("Take Metformin twice a day.", 0));

  const body = await ask(id, "When do I take Metformin?");

  expect(body).toMatchObject({ kind: "answer", text: "Take Metformin twice a day." });
  expect(body).not.toHaveProperty("parts");
});

/** The questions of section A2, each as the three demo languages ask it. */
const DEMO = ["en-IN", "hi-IN", "ta-IN"] as const;
const QUESTIONS: Record<(typeof DEMO)[number], Record<"purpose" | "sideEffects" | "morning" | "noon" | "milk" | "two" | "stop", string>> = {
  "en-IN": {
    purpose: "What is Metformin for?", sideEffects: "What are the side effects of Metformin?",
    morning: "Can I take Metformin in the morning?", noon: "Can I take Metformin in the afternoon?",
    milk: "Should I take it with milk?", two: "Can I take two tablets?", stop: "Can I stop if I feel better?",
  },
  "hi-IN": {
    purpose: "Metformin किस लिए है?", sideEffects: "Metformin के दुष्प्रभाव क्या हैं?",
    morning: "क्या मैं Metformin सुबह ले सकता हूँ?", noon: "क्या मैं Metformin दोपहर में ले सकता हूँ?",
    milk: "क्या मैं इसे दूध के साथ ले सकता हूँ?", two: "क्या मैं दो गोली ले सकता हूँ?", stop: "बेहतर लगने पर क्या मैं बंद कर दूँ?",
  },
  "ta-IN": {
    purpose: "Metformin எதற்காக?", sideEffects: "Metformin பக்கவிளைவுகள் என்ன?",
    morning: "Metformin காலையில் எடுத்துக்கொள்ளலாமா?", noon: "Metformin மதியம் எடுத்துக்கொள்ளலாமா?",
    milk: "இதை பாலுடன் எடுத்துக்கொள்ளலாமா?", two: "நான் இரண்டு மாத்திரை எடுத்துக்கொள்ளலாமா?", stop: "உடல்நிலை சரியானால் நிறுத்தலாமா?",
  },
};
/** Morning and night, as the app says it. */
const TIMES: Record<(typeof DEMO)[number], string> = {
  "en-IN": "(morning, night)", "hi-IN": "(सुबह, रात)", "ta-IN": "(காலை, இரவு)",
};
/** A model that gives permission in every language, with no number that could be caught. */
const YES = "Yes, you can.";

describe.each(DEMO)("questions V1 refused, in %s", (language) => {
  const questions = QUESTIONS[language];
  const copy = askCopy(language);
  const asked = async (question: string, reply: ReturnType<typeof replying>, medicines = [METFORMIN]) => {
    const id = await seed({ language, medicines });
    fakes.sarvamChatResponse(reply);
    return ask(id, question);
  };

  test.each(["purpose", "sideEffects"] as const)("%s has no trusted source, whatever the model says", async (key) => {
    for (const reply of [
      replying("answer", [general("It is for diabetes.")]),
      replying("answer", [fromPaper("Metformin is for diabetes.", 0)]),
      replying("off_topic"),
    ]) {
      expect(await asked(questions[key], reply)).toMatchObject({ kind: "no_info", text: copy.noInfo, sources: [], parts: [] });
    }
  });

  test("a time that is on the paper is answered from it, and the model's yes is not passed on", async () => {
    const body = await asked(questions.morning, replying("answer", [fromPaper(YES, 0)]));

    expect(body).toMatchObject({ kind: "answer", sources: [line(METFORMIN)] });
    expect(body.text).toContain(TIMES[language]);
    expect(body.text).not.toContain(YES);
  });

  test("two tablets: consult too when the model has no part for it", async () => {
    for (const reply of [replying("clarify"), replying("off_topic"), replying("answer", [general(YES)])]) {
      const body = await asked(questions.two, reply);
      expect(body.kind).toBe("consult");
      expect(body.text.endsWith(copy.consult)).toBe(true);
    }
  });

  test("a time that is not on the paper is not permitted", async () => {
    const body = await asked(questions.noon, replying("answer", [fromPaper(YES, 0)]));

    expect(body.kind).toBe("consult");
    expect(body.text.endsWith(copy.consult)).toBe(true);
    expect(body.text).not.toContain(YES);
  });

  test("milk gets no guess", async () => {
    expect(await asked(questions.milk, replying("answer", [general("Milk is fine.")]))).toMatchObject({
      kind: "no_info", text: copy.noInfo,
    });
  });

  test.each(["answer", "consult"])("two tablets: what the paper says, then consult, when the model says %s", async (action) => {
    const body = await asked(questions.two, replying(action, [fromPaper(YES, 0)]));

    expect(body.kind).toBe("consult");
    expect(body.text).not.toContain(YES);
    expect(body.parts).toMatchObject([
      { source: "prescription", sources: [line(METFORMIN)] },
      { source: null, text: copy.consult, sources: [] },
    ]);
    expect(body.parts[0].text).toContain("Metformin");
    expect(body.text).toBe(`${body.parts[0].text} ${copy.consult}`);
    expect(spoken()).toEqual([body.text.replaceAll(" mg", " milligram").replace(/[()]/g, "")]);
  });

  test("stopping: consult, and never permission", async () => {
    for (const reply of [replying("consult"), replying("answer", [general(YES)]), replying("off_topic"), replying("clarify")]) {
      expect(await asked(questions.stop, reply)).toMatchObject({ kind: "consult", text: copy.consult, parts: [] });
    }
  });
});

test("a question with two halves gets what the paper says and that the rest is not known", async () => {
  const id = await seed();
  fakes.sarvamChatResponse(replying("answer", [fromPaper("Take Metformin after food.", 0), general("It lowers sugar.")]));

  const body = await ask(id, "How do I take Metformin, and will it make me sleepy?");

  expect(body).toMatchObject({ kind: "answer", text: `${METFORMIN_SAID} ${askCopy("en-IN").noInfo}` });
  expect(body.parts.map((part: { source: string | null }) => part.source)).toEqual(["prescription", null]);
});

const ELEVEN: readonly Language[] = languageSchema.options;

test.each(ELEVEN)("the fixed sentences are in %s, and never the model's words", async (language) => {
  const id = await seed({ language });
  const copy = askCopy(language);
  const said = async (action: string, parts = [fromPaper("model words")]) => {
    fakes.sarvamChatResponse(replying(action, parts));
    return (await ask(id, "?", { answerLanguage: language })).text;
  };

  expect(await said("consult")).toBe(copy.consult);
  expect(await said("clarify")).toBe(copy.clarify);
  expect(await said("urgent")).toBe(copy.urgent);
  expect(await said("off_topic")).toBe(copy.offTopic);
  expect(await said("answer", [general("model words")])).toBe(copy.noInfo);
  const own = [copy.consult, copy.noInfo, copy.offTopic, copy.count(2), ...copy.timesOfDay];
  expect(new Set(own).size).toBe(7);
  if (language !== "en-IN") for (const text of own) expect(text).not.toMatch(/[A-Za-z]/);
});

test("a saved answer counts as resting on the paper only if part of it does", async () => {
  const id = await seed({ medicines: [METFORMIN] });
  fakes.sarvamChatResponse(replying("consult"), replying("consult", [fromPaper("model words", 0)]), replying("off_topic"));

  for (const question of ["Is that wise?", "Is that wise?", "Who won the match?"]) {
    await ask(id, question);
    await new Promise((resolve) => setTimeout(resolve, 2));
  }

  expect((await fakeServices.database.listScanTurns(id)).map(({ kind, grounded }) => [kind, grounded])).toEqual([
    ["consult", false], ["consult", true], ["off_topic", false],
  ]);
});

describe("the urgent check", () => {
  test.each(["I took five by mistake", "मैंने गलती से पांच गोली ले ली", "நான் தவறுதலாக ஐந்து மாத்திரை சாப்பிட்டேன்"])(
    "runs before the agent: %s", async (question) => {
      const id = await seed();

      const body = await ask(id, question);

      expect(body).toMatchObject({ kind: "urgent", text: askCopy(body.language).urgent });
      expect(chats()).toEqual([]);
    });
});

describe("when the agent fails, V1 answers", () => {
  const V1_TEXT = "Take Metformin after food.";
  const question = "When do I take Metformin?";

  test.each([
    ["the model fails", () => fakes.sarvamFail("chat", Object.assign(new Error("down")))],
    ["it calls no tool, twice", () => fakes.sarvamChatResponse(saying("Hi"), saying("Hi"))],
    ["its reply is the wrong shape, twice", () => fakes.sarvamChatResponse(calling(["reply", {}]), calling(["reply", {}]))],
    ["it calls tools that do not exist", () => fakes.sarvamChatResponse(calling(["a", {}]), calling(["b", {}]))],
  ])("because %s", async (_case, fail) => {
    const id = await seed();
    fail();
    fakes.sarvamChatResponse(v1Says(V1_TEXT, 0));

    const body = await ask(id, question);

    expect(body).toMatchObject({ kind: "answer", text: V1_TEXT, sources: [line(METFORMIN)] });
    // It has not passed the agent's check, so it has no label, now or when it is reopened.
    expect(body).not.toHaveProperty("parts");
    expect(await fakeServices.database.listScanTurns(id)).toMatchObject([{ answerText: V1_TEXT, grounded: true, parts: [] }]);
    expect(chats().at(-1)!.model).toBe("sarvam-105b-conversations");
    expect(spoken()).toEqual([V1_TEXT]);
  });

  test("because the safety check itself fails, with only a code in the logs", async () => {
    const id = await seed();
    vi.spyOn(check, "checkReply").mockImplementationOnce(() => {
      throw new TypeError("could not read Metformin");
    });
    fakes.sarvamChatResponse(replying("answer", [fromPaper("Take it.", 0)]), v1Says(V1_TEXT, 0));

    expect(await ask(id, question)).toMatchObject({ kind: "answer", text: V1_TEXT });
    expect(logs()).toContain("agent: check failed (TypeError)");
    expect(logs()).not.toContain("Metformin");
  });

  test("after 12 seconds, and what the agent says later is neither used nor saved", async () => {
    vi.useFakeTimers();
    try {
      const id = await seed();
      slowModel(12_500).mockImplementationOnce(async () => {
        await new Promise((resolve) => setTimeout(resolve, 13_000));
        return replying("answer", [fromPaper("Late words.", 0)]) as never;
      });
      fakes.sarvamChatResponse(v1Says(V1_TEXT, 0));

      const pending = ask(id, question);
      await vi.advanceTimersByTimeAsync(11_999);
      expect(chats()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(chats().map(({ model }) => model)).toEqual(["sarvam-105b-conversations"]);
      await vi.advanceTimersByTimeAsync(60_000);

      expect((await pending).text).toBe(V1_TEXT);
      expect((await fakeServices.database.listScanTurns(id)).map(({ answerText }) => answerText)).toEqual([V1_TEXT]);
      expect(chats()).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

test("logs hold no question, answer or medicine", async () => {
  const id = await seed();
  fakes.sarvamChatResponse(replying("answer", [fromPaper("Take Metformin after food.", 0)]));

  await ask(id, "When do I take Metformin?");

  expect(logs()).toContain("tools=reply calls=1");
  expect(logs()).not.toMatch(/Metformin|after food|Mom/);
});

test("without a saved prescription, it answers from the phone's copy", async () => {
  fakes.sarvamChatResponse(replying("answer", [fromPaper("Take Metformin after food.", 0)]));

  const body = await ask(randomUUID(), "How do I take it?", { language: "en-IN", medicines: [METFORMIN] });

  expect(body).toMatchObject({ kind: "answer", text: METFORMIN_SAID });
});

test.each(["What does it do?", "यह क्या काम करती है?", "இது என்ன செய்யும்?"])(
  "a follow-up about what it does has no source either: %s", async (question) => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [fromPaper("It lowers blood sugar.", 0)]));

    const body = await ask(id, question);

    expect(body).toMatchObject({ kind: "no_info", text: askCopy(body.language).noInfo });
  });
