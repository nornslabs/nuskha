/** "What does it do?", answered from a medicine label by way of the lookup tool. */
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { askCopy } from "@/lib/answer/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import { lookupCopy } from "@/lib/medicine-info/copy";
import { languageSchema, type Language } from "@/lib/records";
import { absent, ask, hear, line, medicine, METFORMIN, METFORMIN_SAID, ok, PANTOPRAZOLE, seed, USER } from "./asking";
import {
  calling, chats, FORBIDDEN_FIELDS, fromPaper, general, generalAbout, lookingUp, METFORMIN_LABEL, picking, replying, watchLogs,
} from "./scripted";

const USES = "Metformin is commonly used for type 2 diabetes.";
const EFFECTS = "Possible side effects of Metformin include diarrhea, headache.";
const DISCLAIMER =
  "General information from US medicine labels. It may differ from your medicine. Ask your doctor or pharmacist before making any change.";
const NO_INFO = "I don't have reliable information about this medicine. Please consult your pharmacist.";
const PICKED = picking(["type 2 diabetes mellitus"], ["diarrhea", "headache"]);
const DAY_MS = 24 * 60 * 60 * 1_000;

let logs: () => string;
beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  fakes.medicineLabels(METFORMIN_LABEL);
  logs = watchLogs();
});

const spoken = () =>
  fakes.sarvamCalls().filter(({ operation }) => operation === "speak").map(({ request }) => request.text);
/** The model looks this medicine up, reads its label, and replies about it. */
const looksUp = (index = 0, picked: unknown = PICKED) =>
  fakes.sarvamChatResponse(lookingUp(index), picked, replying("answer", [generalAbout(index)]));
const toolResult = (at: number) => JSON.parse(chats()[at].messages.at(-1)!.content!);

describe("what a medicine is for", () => {
  test("is said as common use, labelled general, spoken in the same words, and saved", async () => {
    const id = await seed();
    looksUp();

    const body = await ask(id, "What does Metformin do?");

    const parts = [{ source: "general", text: USES, sources: [] }, { source: null, text: DISCLAIMER, sources: [] }];
    expect(body).toMatchObject({ kind: "answer", text: `${USES} ${DISCLAIMER}`, sources: [], parts });
    expect(spoken()).toEqual([body.text]);
    expect(await fakeServices.database.listScanTurns(id)).toMatchObject([{ kind: "answer", parts, answerText: body.text }]);
  });

  test("side effects are said when they are what was asked for", async () => {
    looksUp();
    expect((await ask(await seed(), "What are the side effects of Metformin?")).text).toBe(`${EFFECTS} ${DISCLAIMER}`);
  });

  test("both are said when both are asked for", async () => {
    looksUp();
    expect((await ask(await seed(), "What is Metformin for, and does it have side effects?")).text)
      .toBe(`${USES} ${EFFECTS} ${DISCLAIMER}`);
  });

  test("a follow-up about 'the second one' works", async () => {
    const id = await seed({ medicines: [PANTOPRAZOLE, METFORMIN] });
    looksUp(1);

    expect((await ask(id, "And what does the second one do?")).text).toBe(`${USES} ${DISCLAIMER}`);
  });

  test("a comparison with an older prescription is kept beside it, each with its own label", async () => {
    await seed({ person: "Mom", createdAt: "2026-11-01T10:00:00.000Z", medicines: [METFORMIN, PANTOPRAZOLE] });
    const id = await seed({ person: "Mom", createdAt: "2026-12-01T10:00:00.000Z", medicines: [METFORMIN] });
    fakes.sarvamChatResponse(
      lookingUp(0), PICKED, calling(["get_prescription", {}]), calling(["compare_prescriptions", {}]),
      replying("answer", [{ source: "memory", text: "", medicineIndexes: [] }, generalAbout(0)]),
    );

    const body = await ask(id, "What does Metformin do, and is my prescription the same as last time?");

    expect(body.parts.map(({ source }: { source: string | null }) => source)).toEqual(["memory", "general", null]);
    expect(body.text).toContain("Not on the new paper: Pantoprazole");
    expect(body.text).toContain(USES);
  });

  test("the paper and general information each keep their own label", async () => {
    fakes.sarvamChatResponse(lookingUp(0), PICKED, replying("answer", [fromPaper("After food.", 0), generalAbout(0)]));

    const body = await ask(await seed(), "When should I take Metformin and what is it for?");

    expect(body.parts).toEqual([
      { source: "prescription", text: METFORMIN_SAID, sources: [line(METFORMIN)] },
      { source: "general", text: USES, sources: [] },
      { source: null, text: DISCLAIMER, sources: [] },
    ]);
  });

  test("never why this doctor chose it, whatever the model says", async () => {
    const id = await seed();
    fakes.sarvamChatResponse(lookingUp(0), PICKED, replying("answer", [
      { source: "general", text: "Your doctor gave you this because you have diabetes.", medicineIndexes: [0] },
    ]));

    const { text } = await ask(id, "Why did my doctor give me Metformin?");

    expect(text).toBe(`${USES} ${DISCLAIMER}`);
    expect(text).not.toMatch(/you have|gave you/);
  });
});

describe("which medicine is looked up", () => {
  const named = (name: string, genericName: string | null, more = {}) =>
    medicine(name, [1, 0, 1], null, 5, { genericName: genericName ? ok(genericName) : absent, ...more });
  const requested = async (written: ReturnType<typeof medicine>) => {
    const id = await seed({ medicines: [written] });
    fakes.sarvamChatResponse(lookingUp(0), replying("answer", [generalAbout(0)]));
    await ask(id, "What does it do?");
    return fakes.medicineLabelRequests();
  };

  test.each([
    ["the generic name before the name as written", named("Glycomet", "Metformin"), ["metformin"]],
    ["the name as written when there is no generic name", named("Tab. Metformin 500 mg", null), ["metformin"]],
    ["the American name", named("Crocin", "Paracetamol"), ["acetaminophen"]],
    ["the American name with the salt that is written", named("Salbutamol Sulphate", null), ["albuterol sulfate"]],
    ["every ingredient of a combination", named("Telma AM", "Telmisartan 40 mg + Amlodipine 5 mg"), ["amlodipine", "telmisartan"]],
  ])("%s", async (_case, written, expected) => {
    expect(await requested(written)).toEqual([expected]);
  });

  test.each([
    ["a name that was not read with confidence", named("Metfor", null, { name: { value: "Metformin", state: "check" } })],
    ["words that are not a name", named("Metformin for Asha Rao of Pune", null)],
    ["a name in another script", named("मेटफॉर्मिन", null)],
    ["a cream, whose use is not that of a tablet", named("Diclofenac", null, { form: ok("gel") })],
  ])("nothing is sent for %s", async (_case, written) => {
    expect(await requested(written)).toEqual([]);
  });

  test("only a medicine on the prescription can be asked for, by its place on it", async () => {
    const id = await seed({ medicines: [METFORMIN] });
    fakes.sarvamChatResponse(lookingUp(4), replying("answer", [generalAbout(4)]));

    expect(await ask(id, "What does Warfarin do?")).toMatchObject({ kind: "no_info", text: NO_INFO });
    expect(fakes.medicineLabelRequests()).toEqual([]);
  });

  test("a name in place of a number is refused before anything is looked up", async () => {
    fakes.sarvamChatResponse(lookingUp("Warfarin"), replying("answer", [general()]));

    expect(await ask(await seed(), "What does Warfarin do?")).toMatchObject({ kind: "no_info" });
    expect(fakes.medicineLabelRequests()).toEqual([]);
  });

  test("there is no lookup for medicines only the phone has a record of", async () => {
    fakes.sarvamChatResponse(replying("answer", [general()]));

    const body = await ask(randomUUID(), "What does it do?", { language: "en-IN", medicines: [METFORMIN] });

    expect(body.kind).toBe("no_info");
    expect(chats()[0].tools?.map((tool) => tool.function.name)).not.toContain("lookup_medicine");
  });
});

describe("what is sent, and to whom", () => {
  test("the source of labels gets a name, and no model gets a dose from a label", async () => {
    const id = await seed({ person: "Asha" });
    looksUp();

    await ask(id, "What does Metformin do?");

    expect(fakes.medicineLabelRequests()).toEqual([["metformin"]]);
    const told = JSON.stringify(fakes.sarvamCalls());
    expect(told).toContain("adjunct to diet and exercise");
    for (const [field, [text]] of Object.entries(FORBIDDEN_FIELDS)) {
      expect(told).not.toContain(field);
      expect(told).not.toContain(text);
    }
  });

  test("the model that reads the label is told of no question, person or prescription", async () => {
    looksUp();
    await ask(await seed({ person: "Asha" }), "What does Metformin do for Asha?");

    const reader = JSON.stringify(chats()[1]);
    expect(reader).not.toMatch(/Asha|What does Metformin do|1-0-1|30 days|After/);
  });

  test("the agent gets the checked phrases, not the label", async () => {
    looksUp(0, picking(["type 2 diabetes mellitus", "obesity"], ["diarrhea"]));
    await ask(await seed(), "What does Metformin do?");

    expect(toolResult(2)).toEqual([{ medicineIndex: 0, status: "found", uses: ["type 2 diabetes"], sideEffects: ["diarrhea"] }]);
  });

  test("logs hold no medicine, phrase or question", async () => {
    looksUp();
    await ask(await seed(), "What does Metformin do?");

    expect(logs()).toContain("tools=lookup_medicine,reply calls=2");
    expect(logs()).toMatch(/medicine-info: found in \d+ms/);
    expect(logs()).not.toMatch(/metformin|diabetes|diarrhea|label-/i);
  });
});

describe("what was looked up is kept", () => {
  const asksAgain = async () => {
    fakes.sarvamChatResponse(lookingUp(0), replying("answer", [generalAbout(0)]));
    return ask(await seed(), "What does Metformin do?");
  };

  test("so a second question asks neither the source nor the reader", async () => {
    looksUp();
    await ask(await seed(), "What does Metformin do?");

    expect((await asksAgain()).text).toBe(`${USES} ${DISCLAIMER}`);
    expect(fakes.medicineLabelRequests()).toHaveLength(1);
    expect(await fakeServices.database.findMedicineInfo("metformin")).toMatchObject({
      labelId: "label-metformin", uses: ["type 2 diabetes"], sideEffects: ["diarrhea", "headache"],
    });
  });

  test.each([[29, 0], [31, 1]])("for 30 days: after %i, the source is asked %i times", async (days, times) => {
    await fakeServices.database.saveMedicineInfo({
      name: "metformin", labelId: "old", uses: ["high blood pressure"], sideEffects: [],
      fetchedAt: new Date(Date.now() - days * DAY_MS).toISOString(),
    });
    fakes.sarvamChatResponse(lookingUp(0), ...(times ? [PICKED] : []), replying("answer", [generalAbout(0)]));

    const { text } = await ask(await seed(), "What does Metformin do?");

    expect(fakes.medicineLabelRequests()).toHaveLength(times);
    expect(text).toContain(times ? "type 2 diabetes" : "high blood pressure");
  });

  test("and so is that there is no label", async () => {
    const id = await seed({ medicines: [medicine("Aceclofenac", [1, 0, 1], null, 5)] });
    for (let time = 0; time < 2; time += 1) {
      fakes.sarvamChatResponse(lookingUp(0), replying("answer", [generalAbout(0)]));
      expect(await ask(id, "What does it do?")).toMatchObject({ kind: "no_info", text: NO_INFO });
    }
    expect(fakes.medicineLabelRequests()).toHaveLength(1);
  });

  test("but not a label the reader made nothing of", async () => {
    looksUp(0, picking(["obesity"]));
    expect(await ask(await seed(), "What does Metformin do?")).toMatchObject({ kind: "no_info", text: NO_INFO });
    expect(await fakeServices.database.findMedicineInfo("metformin")).toBeNull();
  });

  test("a broken cache does not stop an answer", async () => {
    vi.spyOn(fakeServices.database, "findMedicineInfo").mockRejectedValue(new Error("Metformin row"));
    vi.spyOn(fakeServices.database, "saveMedicineInfo").mockRejectedValue(new Error("Metformin row"));
    looksUp();

    expect((await ask(await seed(), "What does Metformin do?")).text).toBe(`${USES} ${DISCLAIMER}`);
    expect(logs()).not.toMatch(/metformin/i);
  });
});

describe("when the source cannot say", () => {
  const unavailable = lookupCopy("en-IN").unavailable;

  test("it is called unavailable, not 'no information', and nothing is kept", async () => {
    const id = await seed();
    fakes.medicineLabelsFail(new Error("down"));
    fakes.sarvamChatResponse(lookingUp(0), replying("answer", [generalAbout(0)]));

    const body = await ask(id, "What does Metformin do?");

    expect(body).toMatchObject({ kind: "unavailable", text: unavailable, parts: [] });
    expect(unavailable).not.toBe(NO_INFO);
    expect(toolResult(1)).toEqual([{ medicineIndex: 0, status: "unavailable" }]);
    expect(await fakeServices.database.findMedicineInfo("metformin")).toBeNull();

    fakes.medicineLabelsFail(null);
    looksUp();
    expect((await ask(id, "What does Metformin do?")).text).toContain(USES);
  });

  test("the same when the reader of the label fails", async () => {
    vi.spyOn(fakeServices.medicineLabels, "find").mockImplementation(async () => {
      fakes.sarvamFail("chat", new Error("down"));
      return [METFORMIN_LABEL];
    });
    fakes.sarvamChatResponse(lookingUp(0), replying("answer", [generalAbout(0)]));

    expect(await ask(await seed(), "What does Metformin do?")).toMatchObject({ kind: "unavailable" });
  });

  test("a source that hangs is given up in time for the agent to answer", async () => {
    vi.useFakeTimers();
    try {
      const id = await seed();
      vi.spyOn(fakeServices.medicineLabels, "find").mockImplementation(() => new Promise(() => {}));
      fakes.sarvamChatResponse(lookingUp(0), replying("answer", [generalAbout(0)]));

      const pending = ask(id, "What does Metformin do?");
      await vi.advanceTimersByTimeAsync(6_000);

      expect(await pending).toMatchObject({ kind: "unavailable" });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a question the label does not answer", () => {
  test.each([
    "Should I take Metformin with milk?",
    "What are the interactions of Metformin with alcohol?",
    "Is Metformin safe in pregnancy?",
    "What does Metformin do with aspirin?",
    "क्या Metformin दूध के साथ लेनी चाहिए?",
    "Metformin பாலுடன் எடுத்துக்கொள்ளலாமா?",
  ])("gets no use or side effect in its place: %s", async (question) => {
    looksUp();

    const body = await ask(await seed({ medicines: [METFORMIN] }), question);

    expect(["no_info", "consult"]).toContain(body.kind);
    expect(body.text).not.toMatch(/diabetes|diarrhea/);
  });

  test("advice still ends in consult, with no general information", async () => {
    looksUp();
    const body = await ask(await seed(), "Can I stop Metformin if I feel better?");

    expect(body.kind).toBe("consult");
    expect(body.text.endsWith(askCopy("en-IN").consult)).toBe(true);
    expect(body.text).not.toContain("diabetes");
  });
});

test.each([
  "What is Metformin for? Can I take two?",
  "What is Metformin for and can I take two tablets?",
  "Metformin किस लिए है और क्या मैं दो गोली ले सकता हूँ?",
])("one that asks permission too ends in consult: %s", async (question) => {
  fakes.translations({ "type 2 diabetes": "टाइप 2 मधुमेह" });
  looksUp();

  const body = await ask(await seed(), question);

  expect(body.kind).toBe("consult");
  expect(body.text.endsWith(askCopy(body.language).consult)).toBe(true);
});

test("of two medicines, the one that is not found is named", async () => {
  const id = await seed({ medicines: [METFORMIN, medicine("Aceclofenac", [1, 0, 1], null, 5)] });
  fakes.sarvamChatResponse(lookingUp(0), PICKED, lookingUp(1), replying("answer", [generalAbout(0, 1)]));

  const { text } = await ask(id, "What are Metformin and Aceclofenac for?");

  expect(text).toBe(`${USES} ${DISCLAIMER} I don't have reliable information about Aceclofenac. Please consult your pharmacist.`);
});

const DEMO: Partial<Record<Language, { purpose: string; effects: string; use: string; effect: string }>> = {
  "hi-IN": { purpose: "Metformin किस लिए है?", effects: "Metformin के दुष्प्रभाव क्या हैं?", use: "टाइप 2 मधुमेह", effect: "दस्त" },
  "ta-IN": { purpose: "Metformin எதற்காக?", effects: "Metformin பக்கவிளைவுகள் என்ன?", use: "வகை 2 நீரிழிவு நோய்", effect: "வயிற்றுப்போக்கு" },
};

describe.each(Object.entries(DEMO))("in %s", (language, words) => {
  const copy = lookupCopy(language as Language);
  beforeEach(() => fakes.translations({ "type 2 diabetes": words!.use, diarrhea: words!.effect }));

  test("the use and the side effects are said in that language", async () => {
    looksUp(0, picking(["type 2 diabetes mellitus"], ["diarrhea"]));
    const use = await ask(await seed(), words!.purpose);
    fakes.sarvamChatResponse(lookingUp(0), replying("answer", [generalAbout(0)]));
    const effects = await ask(await seed(), words!.effects);

    expect(use).toMatchObject({ kind: "answer", language, text: `${copy.uses("Metformin", words!.use)} ${copy.disclaimer}` });
    expect(effects.text).toBe(`${copy.sideEffects("Metformin", words!.effect)} ${copy.disclaimer}`);
    expect(spoken()).toEqual([use.text, effects.text]);
  });

  test("a phrase that was not translated is not read out in English", async () => {
    looksUp(0, picking(["type 2 diabetes mellitus"], ["diarrhea", "headache"]));

    const { text } = await ask(await seed(), words!.effects);

    expect(text).toContain(words!.effect);
    expect(text).not.toContain("headache");
  });

  test("a translator that is down is unavailable, not 'no information'", async () => {
    looksUp();
    fakes.sarvamFail("translate", new Error("down"), new Error("down"));

    expect(await ask(await seed(), words!.purpose)).toMatchObject({ kind: "unavailable", text: copy.unavailable });
  });
});

describe.each([
  ["en-IN", "What does Metformin do?", USES],
  ["hi-IN", "Metformin किस लिए है?", "टाइप 2 मधुमेह"],
  ["ta-IN", "Metformin எதற்காக?", "வகை 2 நீரிழிவு நோய்"],
] as const)("asked by voice in %s", (language, words, use) => {
  test("the recording becomes the question, and the answer is spoken in that language", async () => {
    if (language !== "en-IN") fakes.translations({ "type 2 diabetes": use });
    const id = await seed();
    fakes.sarvamTranscribeResponse({ transcript: words, language_code: language });

    const heard = await hear(id);
    looksUp();
    const body = await ask(id, heard.transcript, { answerLanguage: heard.detectedLanguage });

    expect(heard).toEqual({ transcript: words, detectedLanguage: language });
    expect(body).toMatchObject({ kind: "answer", language, audio: expect.any(String) });
    expect(body.text).toContain(use);
    expect(fakes.sarvamCalls().filter(({ operation }) => operation === "speak").map(({ request }) => request))
      .toMatchObject([{ text: body.text, language_code: language }]);
  });
});

test.each(languageSchema.options)("the sentences around it are in %s", (language) => {
  const copy = lookupCopy(language);
  const own = [copy.uses("N", "L"), copy.sideEffects("N", "L"), copy.disclaimer, copy.disclaimerByHand, copy.noInfoAbout("N"), copy.unavailable];

  expect(new Set(own).size).toBe(6);
  if (language !== "en-IN") for (const text of own) expect(text).not.toMatch(/[A-Za-z]{2}/);
});
