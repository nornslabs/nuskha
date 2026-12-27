import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/ask/route";
import { hashSecret } from "@/lib/access";
import { askCopy } from "@/lib/answer/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import type { Language, Medicine, Prescription } from "@/lib/records";
import { aMedicine, aPrescription } from "../contract/records";
import { calling, chats, fromPaper, general, replying, saying, slowModel, watchLogs } from "./scripted";

const USER = "00000000-0000-4000-8000-000000000001";
const SECRET = "patient-device-secret";
const ok = <T>(value: T) => ({ value, state: "ok" as const });
const absent = { value: null, state: "missing" as const };

function medicine(name: string, boxes: [number, number, number] | null, food: string | null, days: number, more: Partial<Medicine> = {}): Medicine {
  const written = boxes ? boxes.join("-") : "BD";
  return {
    ...aMedicine(name),
    strength: ok("500 mg"),
    dose: absent,
    frequency: ok(written),
    timesPerDay: ok(boxes ? boxes.reduce((sum, amount) => sum + amount, 0) : 2),
    boxes: boxes ? ok(boxes) : absent,
    foodTiming: food ? ok(food) : absent,
    days: ok(days),
    originalLine: ok(`${name} 500 mg ${written}${food ? ` ${food} food` : ""} x ${days} days`),
    ...more,
  };
}

const METFORMIN = medicine("Metformin", [1, 0, 1], "After", 30);
const PANTOPRAZOLE = medicine("Pantoprazole", [1, 0, 0], "Before", 15);

async function seed(changes: Partial<Prescription> = {}): Promise<string> {
  const prescription = aPrescription({
    secretHash: hashSecret(SECRET), language: "en-IN", userId: USER, medicines: [METFORMIN, PANTOPRAZOLE], ...changes,
  });
  await fakeServices.database.savePrescription(prescription);
  return prescription.id;
}

let ip = 0;
async function post(id: string, question: string, more: object = {}) {
  ip = (ip % 250) + 1;
  return askRoute(new Request("http://localhost/api/ask", {
    method: "POST",
    headers: { "x-real-ip": `203.0.113.${ip}`, "x-prescription-secret": SECRET, "content-type": "application/json" },
    body: JSON.stringify({ id, question, ...more }),
  }));
}

async function ask(id: string, question: string, more: object = {}) {
  const response = await post(id, question, more);
  expect(response.status).toBe(200);
  return response.json();
}

const v1Says = (answer: string, ...medicineIndexes: number[]) =>
  saying(JSON.stringify({ action: "answer", answer, medicineIndexes }));
const spoken = () =>
  fakes.sarvamCalls().filter(({ operation }) => operation === "speak").map(({ request }) => request.text);
/** The data the model was given with the question. */
const context = (at = 0) => JSON.parse(chats()[at].messages[1].content!);
const line = ({ name, originalLine }: Medicine) => ({ medicine: name.value, originalLine: originalLine.value });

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

    const parts = [{ source: "prescription", text, sources: [line(METFORMIN)] }];
    expect(body).toMatchObject({ kind: "answer", text, sources: [line(METFORMIN)], parts, language: "en-IN" });
    expect(await fakeServices.database.listScanTurns(id)).toMatchObject([
      { id: body.turnId, answerText: text, kind: "answer", parts, grounded: true },
    ]);
  });

  test("are spoken in the same words as they are written, all parts together", async () => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [
      fromPaper("Metformin is after food.", 0), fromPaper("Pantoprazole is before food.", 1),
    ]));

    const body = await ask(id, "Are they before food?");

    expect(body.text).toBe("Metformin is after food. Pantoprazole is before food.");
    expect(spoken()).toEqual([body.text]);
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

    expect(body.text).toBe("Take Pantoprazole once a day, in the morning.");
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
    expect(metformin).toMatchObject({ howOften: "2 times a day", timesOfDay: ["morning", "night"] });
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
    ["no words", fromPaper("  ", 0)],
    ["a medicine it does not cite", fromPaper("Pantoprazole is before food.", 0)],
    ["the other food timing", fromPaper("Take Metformin before food.", 0)],
    ["a time of day that is not on the paper", fromPaper("Take Metformin at noon.", 0)],
    ["only one of its times of day", fromPaper("Take Metformin in the morning.", 0)],
  ])("removes one with %s, and keeps the rest", async (_case, bad) => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [bad, good]));

    expect(await ask(id, "Tell me about them")).toMatchObject({ kind: "answer", text: good.text, sources: [line(METFORMIN)] });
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

  test("lets a count of the medicines through", async () => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [fromPaper("There are 2 medicines: Metformin and Pantoprazole.", 0, 1)]));

    expect(await ask(id, "How many are there?")).toMatchObject({ kind: "answer" });
  });
});

/** "Once" and "twice" a day, two ways each. */
const TIMES_A_DAY: Record<Language, { once: string[]; twice: string[] }> = {
  "en-IN": { once: ["once a day", "one tablet daily"], twice: ["twice a day", "2 times daily"] },
  "hi-IN": { once: ["दिन में एक बार", "रोज़ 1 बार"], twice: ["दिन में दो बार", "एक दिन में 2 बार"] },
  "bn-IN": { once: ["দিনে একবার", "প্রতিদিন ১ বার"], twice: ["দিনে দুবার", "দিনে ২ বার"] },
  "mr-IN": { once: ["दिवसातून एकदा", "दररोज 1 वेळ"], twice: ["दिवसातून दोनदा", "दिवसातून 2 वेळा"] },
  "ta-IN": { once: ["ஒரு நாளைக்கு ஒரு முறை", "தினமும் ஒருமுறை"], twice: ["ஒரு நாளைக்கு இரண்டு முறை", "தினமும் 2 வேளை"] },
  "te-IN": { once: ["రోజుకు ఒకసారి", "రోజుకు 1 సారి"], twice: ["రోజుకు రెండు సార్లు", "రోజుకు 2 సార్లు"] },
  "kn-IN": { once: ["ದಿನಕ್ಕೆ ಒಮ್ಮೆ", "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ"], twice: ["ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ", "ದಿನಕ್ಕೆ 2 ಸಲ"] },
  "gu-IN": { once: ["દિવસમાં એક વાર", "દરરોજ 1 વખત"], twice: ["દિવસમાં બે વાર", "દિવસમાં 2 વખત"] },
  "pa-IN": { once: ["ਦਿਨ ਵਿੱਚ ਇੱਕ ਵਾਰ", "ਰੋਜ਼ 1 ਵਾਰ"], twice: ["ਦਿਨ ਵਿੱਚ ਦੋ ਵਾਰ", "ਦਿਨ ਵਿੱਚ 2 ਵਾਰੀ"] },
  "ml-IN": { once: ["ദിവസത്തിൽ ഒരു തവണ", "ദിവസവും ഒരു നേരം"], twice: ["ദിവസത്തിൽ രണ്ട് തവണ", "ദിവസം 2 പ്രാവശ്യം"] },
  "od-IN": { once: ["ଦିନକୁ ଥରେ", "ଦିନକୁ 1 ଥର"], twice: ["ଦିନକୁ ଦୁଇ ଥର", "ଦିନକୁ 2 ଥର"] },
};

describe.each(Object.entries(TIMES_A_DAY) as [Language, { once: string[]; twice: string[] }][])(
  "how often, in %s",
  (language, { once, twice }) => {
    const answerTo = async (medicines: Medicine[], text: string, ...cited: number[]) => {
      const id = await seed({ language, medicines });
      fakes.sarvamChatResponse(replying("answer", [fromPaper(text, ...cited)]));
      return (await ask(id, "?", { answerLanguage: language })).kind;
    };

    test("must match a line that says 1-0-1", async () => {
      for (const words of twice) expect(await answerTo([METFORMIN], `Metformin: ${words}.`, 0), words).toBe("answer");
      for (const words of once) expect(await answerTo([METFORMIN], `Metformin: ${words}.`, 0), words).toBe("refusal");
    });

    test("must match a line that says 1-0-0", async () => {
      for (const words of once) expect(await answerTo([PANTOPRAZOLE], `Pantoprazole: ${words}.`, 0), words).toBe("answer");
      for (const words of twice) expect(await answerTo([PANTOPRAZOLE], `Pantoprazole: ${words}.`, 0), words).toBe("refusal");
    });

    test("is checked against the medicine it is said of", async () => {
      const both = (metformin: string, pantoprazole: string) =>
        answerTo([METFORMIN, PANTOPRAZOLE], `Metformin: ${metformin}, Pantoprazole: ${pantoprazole}.`, 0, 1);

      expect(await both(twice[0], once[0])).toBe("answer");
      expect(await both(once[0], twice[0])).toBe("refusal");
    });
  },
);

/** A whole answer as a model words it: how often, the times of day and food, all as on the paper. */
const IN_FULL: Record<Language, string> = {
  "en-IN": "Take Metformin 500 mg twice a day, in the morning and at night, after food, for 30 days.",
  "hi-IN": "Metformin को 30 दिन तक दिन में दो बार लेना है - एक बार सुबह और एक बार रात में।",
  "bn-IN": "Metformin দিনে 2 বার, সকালে ও রাতে, খাবার পরে খান।",
  "mr-IN": "Metformin दिवसातून 2 वेळा, सकाळी आणि रात्री, जेवणानंतर घ्या.",
  "ta-IN": "Metformin மாத்திரையை ஒரு நாளைக்கு 2 முறை, காலையிலும் இரவிலும், உணவுக்குப் பிறகு 30 நாட்களுக்கு எடுக்கவும்.",
  "te-IN": "Metformin ను రోజుకు 2 సార్లు, ఉదయం మరియు రాత్రి, భోజనం తర్వాత తీసుకోండి.",
  "kn-IN": "Metformin ಅನ್ನು ದಿನಕ್ಕೆ 2 ಬಾರಿ, ಬೆಳಿಗ್ಗೆ ಮತ್ತು ರಾತ್ರಿ, ಊಟದ ನಂತರ ತೆಗೆದುಕೊಳ್ಳಿ.",
  "gu-IN": "Metformin દિવસમાં 2 વાર, સવારે અને રાત્રે, જમ્યા પછી લો.",
  "pa-IN": "Metformin ਦਿਨ ਵਿੱਚ 2 ਵਾਰ, ਸਵੇਰੇ ਅਤੇ ਰਾਤ ਨੂੰ, ਖਾਣੇ ਤੋਂ ਬਾਅਦ ਲਓ।",
  "ml-IN": "Metformin ദിവസത്തിൽ 2 തവണ, രാവിലെയും രാത്രിയും, ഭക്ഷണശേഷം കഴിക്കുക.",
  "od-IN": "Metformin ଦିନକୁ 2 ଥର, ସକାଳେ ଓ ରାତିରେ, ଖାଇବା ପରେ ନିଅନ୍ତୁ।",
};

test.each(Object.entries(IN_FULL))("a full and right answer is not refused, in %s", async (language, text) => {
  const id = await seed({ language: language as Language });
  fakes.sarvamChatResponse(replying("answer", [fromPaper(text, 0)]));

  expect(await ask(id, "?", { answerLanguage: language })).toMatchObject({ kind: "answer", text });
});

describe("how often", () => {
  const HALF = medicine("Thyronorm", [0.5, 0, 0.5], null, 30, { frequency: ok("1/2-0-1/2"), timesPerDay: ok(1) });
  const DOUBLE = medicine("Calcium", [2, 0, 2], null, 30);
  const TWICE_NO_TIMES = medicine("Aspirin", null, null, 30);
  const WHEN_NEEDED = medicine("Dolo", null, null, 30, { frequency: ok("SOS"), timesPerDay: absent, whenNeeded: ok(true) });
  const UNCLEAR = medicine("Telma", [1, 0, 1], null, 30, { timesPerDay: { value: 2, state: "check" }, boxes: { value: [1, 0, 1], state: "check" } });

  test.each<[string, Medicine, string, "answer" | "refusal"]>([
    ["half a tablet twice is twice", HALF, "Take Thyronorm 2 times a day.", "answer"],
    ["half a tablet twice is not once", HALF, "Take Thyronorm once a day.", "refusal"],
    ["half a tablet is not 2 tablets", HALF, "Take 2 tablets of Thyronorm.", "refusal"],
    ["two tablets twice is twice", DOUBLE, "Take Calcium twice a day.", "answer"],
    ["two tablets twice is not 4 times", DOUBLE, "Take Calcium 4 times a day.", "refusal"],
    ["BD is twice", TWICE_NO_TIMES, "Take Aspirin twice a day.", "answer"],
    ["BD gives no time of day", TWICE_NO_TIMES, "Take Aspirin in the morning and at night.", "refusal"],
    ["when needed has no count", WHEN_NEEDED, "Take Dolo once a day.", "refusal"],
    ["when needed can be said", WHEN_NEEDED, "Take Dolo only when needed.", "answer"],
    ["an unclear one has no count", UNCLEAR, "Take Telma twice a day.", "refusal"],
    ["weekly is not daily", TWICE_NO_TIMES, "Take Aspirin twice a week.", "refusal"],
    ["an interval is counted", TWICE_NO_TIMES, "Take Aspirin every 30 hours.", "refusal"],
    ["once at each time is not once a day", METFORMIN, "Take Metformin once in the morning and once at night.", "answer"],
    ["twice a day can be told time by time", METFORMIN, "Take Metformin twice a day, once in the morning and once at night.", "answer"],
    ["one tablet a day is once, wherever the name is", METFORMIN, "Take one Metformin tablet each day.", "refusal"],
    ["one tablet each time is not one a day", METFORMIN, "Take 1 tablet of Metformin in the morning and 1 at night, daily.", "answer"],
  ])("%s", async (_case, one, text, kind) => {
    const id = await seed({ medicines: [one] });
    fakes.sarvamChatResponse(replying("answer", [fromPaper(text, 0)]));

    expect((await ask(id, "How often?")).kind).toBe(kind);
  });

  test.each([
    ["said before the names", "Once a day, take Metformin and Pantoprazole.", "refusal"],
    ["said of both at once", "Take Pantoprazole and Metformin twice a day.", "refusal"],
    ["said in the next sentence", "Metformin is after food. Take it once a day.", "refusal"],
    ["a list by time of day", "Morning: Metformin, Pantoprazole. Night: Metformin.", "answer"],
    ["each with its own food timing", "Pantoprazole is before food and Metformin is after food, twice a day.", "answer"],
  ])("with two medicines, %s", async (_case, text, kind) => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [fromPaper(text, 0, 1)]));

    expect((await ask(id, "How often?")).kind).toBe(kind);
  });

  test("V1 is not changed by it: with the agent off the same words still pass", async () => {
    vi.stubEnv("NUSKHA_AGENT", "");
    const id = await seed();
    fakes.sarvamChatResponse(v1Says("Take Metformin once a day.", 0));

    const body = await ask(id, "When do I take Metformin?");

    expect(body).toMatchObject({ kind: "answer", text: "Take Metformin once a day." });
    expect(body).not.toHaveProperty("parts");
  });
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
const SCHEDULE: Record<(typeof DEMO)[number], string> = {
  "en-IN": "Your paper says to take Metformin in the morning and at night.",
  "hi-IN": "पर्चे में Metformin सुबह और रात को लेने के लिए लिखा है।",
  "ta-IN": "சீட்டில் Metformin காலையிலும் இரவிலும் என்று எழுதப்பட்டுள்ளது.",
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

  test("a time that is on the paper is answered from it, with nothing added", async () => {
    const body = await asked(questions.morning, replying("answer", [fromPaper(SCHEDULE[language], 0)]));

    expect(body).toMatchObject({ kind: "answer", text: SCHEDULE[language], sources: [line(METFORMIN)] });
  });

  test("a bare yes to it is not passed on: the paper is read out instead", async () => {
    const body = await asked(questions.morning, replying("answer", [fromPaper(YES, 0)]));

    expect(body.text).not.toContain(YES);
    // In Hindi and Tamil it is in the wrong language, so V1 answers, and refuses.
    expect(body.text.endsWith(language === "en-IN" ? copy.consult : copy.refusal)).toBe(true);
  });

  test("two tablets: consult too when the model has no part for it", async () => {
    for (const reply of [replying("clarify"), replying("off_topic"), replying("answer", [general(YES)])]) {
      const body = await asked(questions.two, reply);
      expect(body.kind).toBe("consult");
      expect(body.text.endsWith(copy.consult)).toBe(true);
    }
  });

  test("a time that is not on the paper is not permitted", async () => {
    const body = await asked(questions.noon, replying("answer", [fromPaper(`${YES} ${SCHEDULE[language]}`, 0)]));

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
    expect(spoken()).toEqual([body.text.replaceAll(" mg", " milligram")]);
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

  expect(body).toMatchObject({ kind: "answer", text: `Take Metformin after food. ${askCopy("en-IN").noInfo}` });
  expect(body.parts.map((part: { source: string | null }) => part.source)).toEqual(["prescription", null]);
});

const ELEVEN = Object.keys(TIMES_A_DAY) as Language[];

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
  const own = [copy.consult, copy.noInfo, copy.offTopic];
  expect(new Set(own).size).toBe(3);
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

    expect(body).toMatchObject({
      kind: "answer", text: V1_TEXT, parts: [{ source: "prescription", text: V1_TEXT, sources: [line(METFORMIN)] }],
    });
    expect(chats().at(-1)!.model).toBe("sarvam-105b-conversations");
    expect(spoken()).toEqual([V1_TEXT]);
  });

  test("because it answered in another language", async () => {
    const id = await seed({ language: "hi-IN" });
    fakes.sarvamChatResponse(
      replying("answer", [fromPaper("Take Metformin after food.", 0)]), v1Says("Metformin खाने के बाद लें।", 0),
    );

    expect(await ask(id, "Metformin कब लेनी है?")).toMatchObject({ kind: "answer", text: "Metformin खाने के बाद लें।" });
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

  expect(body).toMatchObject({ kind: "answer", text: "Take Metformin after food." });
});

test.each(["What does it do?", "यह क्या काम करती है?", "இது என்ன செய்யும்?"])(
  "a follow-up about what it does has no source either: %s", async (question) => {
    const id = await seed();
    fakes.sarvamChatResponse(replying("answer", [fromPaper("It lowers blood sugar.", 0)]));

    const body = await ask(id, question);

    expect(body).toMatchObject({ kind: "no_info", text: askCopy(body.language).noInfo });
  });
