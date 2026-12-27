/**
 * General information is about the medicine that was asked about, by its name alone
 * (review of #194), with NUSKHA_AGENT on. The model is a fake that looks up whatever
 * the test says, right or wrong.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { askCopy } from "@/lib/answer/copy";
import { fakes } from "@/lib/fakes";
import { lookupCopy } from "@/lib/medicine-info/copy";
import type { Language, Medicine } from "@/lib/records";
import { absent, ask, medicine, METFORMIN, ok, seed, USER } from "../agent/asking";
import { generalAbout, lookingUp, METFORMIN_LABEL, picking, replying, watchLogs } from "../agent/scripted";

const COPY = lookupCopy("en-IN");
const NO_INFO = askCopy("en-IN").noInfo;
const USE = "type 2 diabetes";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  watchLogs();
});

const written = (name: string, genericName: Medicine["genericName"] = absent, more: Partial<Medicine> = {}) =>
  medicine(name, [1, 0, 1], null, 5, { genericName, ...more });
const labelFor = (...ingredients: string[]) => ({
  ...METFORMIN_LABEL, id: ingredients.join(),
  openfda: { generic_name: [ingredients.join(" AND ").toUpperCase()], substance_name: ingredients.map((one) => one.toUpperCase()), route: ["ORAL"] },
});

/** The model looks up the one at this place, and says that the answer is about it. */
async function answerTo(question: string, medicines: Medicine[], index = 0, language: Language = "en-IN") {
  const id = await seed({ medicines });
  fakes.sarvamChatResponse(lookingUp(index), picking(["type 2 diabetes mellitus"], ["diarrhea"]), replying("answer", [generalAbout(index)]));
  // The reader is not asked when nothing was looked up.
  fakes.sarvamChatResponse(replying("answer", [generalAbout(index)]));
  return ask(id, question, { answerLanguage: language });
}

describe("one part of a combination is never answered for the whole", () => {
  const LABELS = [labelFor("telmisartan"), labelFor("metformin"), labelFor("telmisartan", "amlodipine")];

  test.each([
    ["the generic name is of one part", written("Telmisartan + Amlodipine", ok("Telmisartan"))],
    ["the generic name is a combination that could not be read", written("Metformin", { value: "Metformin + Vildagliptin", state: "check" })],
    ["the generic name could not be read at all", written("Metformin", { value: null, state: "check" })],
    ["only the name is a combination", written("Telmisartan & Hydrochlorothiazide", ok("Telmisartan"))],
    ["only the generic name is a combination", written("Telmisartan", ok("Telmisartan + Amlodipine"))],
    ["the name was read without confidence, and is a combination", written("x", ok("Telmisartan"), { name: { value: "Telmisartan + Amlo", state: "check" } })],
    ["letters after the name stand for the other part", written("Telmisartan H", ok("Telmisartan"))],
    ["so do letters after a hyphen", written("Telmisartan-AM", ok("Telmisartan"))],
    ["two strengths stand beside one name", written("Telmisartan 40/12.5 mg")],
    ["two strengths are written with a plus", written("Telmisartan", ok("Telmisartan"), { strength: ok("40 mg + 12.5 mg") })],
    ["name and generic name are two medicines", written("Glimepiride", ok("Metformin"))],
  ])("when %s", async (_case, one) => {
    fakes.medicineLabels(...LABELS);
    expect(await answerTo("What does it do?", [one])).toMatchObject({ kind: "no_info", text: NO_INFO });
  });

  test.each([
    ["Telma AM", ok("Telmisartan 40 mg + Amlodipine 5 mg")],
    ["Amlodipine + Telmisartan", ok("Telmisartan and Amlodipine")],
    ["Telmisartan + Amlodipine 40/5 mg", absent],
  ])("a whole one still is: %s", async (name, genericName) => {
    fakes.medicineLabels(...LABELS);
    expect((await answerTo("What does it do?", [written(name, genericName)])).text).toContain(`commonly used for ${USE}.`);
  });
});

describe("a question about another medicine does not get the use of this one", () => {
  test.each([
    ["en-IN", "What is Glimepiride for?"],
    ["en-IN", "What are the side effects of glimepiride?"],
    ["en-IN", "What is Amaryl for?"],
    ["en-IN", "What does Xyzalol do?"],
    ["en-IN", "And insulin, what does it do?"],
    ["en-IN", "What is Metformin XR for?"],
    ["en-IN", "What is Metformin D for?"],
    ["en-IN", "What is Metforman for?"],
    ["en-IN", "What is Metformin+Glimepiride for?", "Metformin + Vildagliptin"],
    ["en-IN", "What is Metformin for?", "Metformin + Vildagliptin"],
    ["hi-IN", "Glimepiride किस लिए है?"],
    ["hi-IN", "ग्लिमेपिराइड किस लिए है?"],
    ["hi-IN", "ज़ायलोल के दुष्प्रभाव क्या हैं?"],
    ["ta-IN", "Glimepiride எதற்காக?"],
    ["ta-IN", "கிளிமிபிரைடு எதற்காக?"],
    ["bn-IN", "Glimepiride এর পার্শ্বপ্রতিক্রিয়া কী?"],
    ["bn-IN", "গ্লিমেপিরাইড এর পার্শ্বপ্রতিক্রিয়া কী?"],
  ] as [Language, string, string?][])("%s: %s", async (language, question, name = "Metformin") => {
    fakes.medicineLabels(METFORMIN_LABEL, labelFor("metformin", "vildagliptin"));
    fakes.translations({ "type 2 diabetes": "टाइप 2 मधुमेह", diarrhea: language === "bn-IN" ? "ডায়রিয়া" : language === "ta-IN" ? "வயிற்றுப்போக்கு" : "दस्त" });
    expect(await answerTo(question, [written(name)], 0, language)).toMatchObject({ kind: "no_info", text: askCopy(language).noInfo });
  });

  test("nor when the other is on an older prescription", async () => {
    fakes.medicineLabels(METFORMIN_LABEL, labelFor("glimepiride"));
    await seed({ person: "Mom", createdAt: "2026-11-01T10:00:00.000Z", medicines: [written("Glimepiride")] });
    expect(await answerTo("What is Glimepiride for?", [METFORMIN])).toMatchObject({ kind: "no_info", text: NO_INFO });
  });

  test("nor when the model looks up the wrong one of two on the paper", async () => {
    fakes.medicineLabels(METFORMIN_LABEL, labelFor("glimepiride"));
    const { text } = await answerTo("What is Glimepiride for?", [METFORMIN, written("Glimepiride")], 0);
    expect(text).toBe(NO_INFO);
  });

  test("when it names this one and another, the other is said to be unknown", async () => {
    fakes.medicineLabels(METFORMIN_LABEL);
    const { text } = await answerTo("What are Metformin and Glimepiride for?", [METFORMIN]);
    expect(text).toBe(`${COPY.uses("Metformin", USE)} ${COPY.disclaimer} ${COPY.noInfoAbout("Glimepiride")}`);
  });

  test.each([
    "What does it do?", "What does the second one do?", "And what is this tablet for?", "Why did my doctor give me this medicine?",
    "What is the morning tablet used for?", "What is Metformin 500 mg for?", "What does metformin do for my mother Asha?",
    "Please tell me what this one is for.", "What is it for, doctor?",
  ])("one that points at it is still answered: %s", async (question) => {
    fakes.medicineLabels(METFORMIN_LABEL);
    expect((await answerTo(question, [written("Aspirin"), METFORMIN], 1)).text).toContain(COPY.uses("Metformin", USE));
  });

  test.each([
    ["hi-IN", "यह दवा किस लिए है?"], ["hi-IN", "यह दवा किस लिए इस्तेमाल होती है?"], ["hi-IN", "दूसरी दवा क्या काम करती है?"], ["hi-IN", "मेटफॉर्मिन किस लिए है?"], ["hi-IN", "मेटफ़ोर्मिन किस लिए दी गई है?"],
    ["ta-IN", "இந்த மருந்து எதற்காக?"], ["ta-IN", "இரண்டாவது மாத்திரை என்ன செய்யும்?"], ["ta-IN", "மெட்ஃபார்மின் எதற்காக?"],
  ] as const)("in %s too: %s", async (language, question) => {
    fakes.medicineLabels(METFORMIN_LABEL);
    const use = language === "hi-IN" ? "टाइप 2 मधुमेह" : "வகை 2 நீரிழிவு நோய்";
    fakes.translations({ [USE]: use });
    expect((await answerTo(question, [written("Aspirin"), METFORMIN], 1, language)).text).toContain(lookupCopy(language).uses("Metformin", use));
  });
});

describe("no dose or instruction is said as part of the name", () => {
  test.each([
    "Metformin 2 tablets daily", "Metformin two tablets", "Metformin 500 mg twice daily", "Metformin 1-0-1", "Take Metformin with food",
    "Metformin (stop insulin)", "Metformin दिन में दो बार", "Metformin for 30 days", "Metformin 2x",
    "Metformin BD", "Metformin half", "Metformin at night", "Metformin before breakfast", "Metformin रात को", "Increase Metformin",
  ])("%s", async (name) => {
    fakes.medicineLabels(METFORMIN_LABEL);
    const { text } = await answerTo("What does it do?", [written(name, ok("Metformin"))]);

    // By the generic name, which is only a name.
    expect([NO_INFO, `${COPY.uses("Metformin", USE)} ${COPY.disclaimer}`]).toContain(text);
  });

  test("nor when it is the one that was not found", async () => {
    fakes.medicineLabels(METFORMIN_LABEL);
    const id = await seed({ medicines: [METFORMIN, written("Aceclofenac 2 tablets daily", ok("Aceclofenac"))] });
    fakes.sarvamChatResponse(lookingUp(0, 1), picking(["type 2 diabetes"], ["diarrhea"]), replying("answer", [generalAbout(0, 1)]));

    expect((await ask(id, "What are they for?")).text).toBe(`${COPY.uses("Metformin", USE)} ${COPY.disclaimer} ${COPY.noInfoAbout("Aceclofenac")}`);
  });
});

describe("a strength in the name does not stop the lookup", () => {
  test.each([
    ["Metformin 500", ["metformin"]],
    ["Amoxycillin (500mg) + Clavulanic Acid (125mg)", ["amoxicillin", "clavulanate"]],
    ["Tab. Metformin 500mg", ["metformin"]],
    ["Metformin (500)", ["metformin"]],
    ["Metformin 0.5 gm", ["metformin"]],
    ["Metformin SR 500", ["metformin"]],
    ["Metformin Hydrochloride Tablets IP 500 mg", ["metformin hydrochloride"]],
    ["Amoxycillin 250 mg/5 ml", ["amoxicillin"]],
  ])("%s", async (name, ingredients) => {
    fakes.medicineLabels(labelFor(...ingredients));
    const { text } = await answerTo("What does it do?", [written(name)]);

    expect(fakes.medicineLabelRequests()).toEqual([ingredients]);
    expect(text).toContain(`commonly used for ${USE}.`);
    expect(text.split(" is commonly")[0]).not.toMatch(/\d/);
  });
});
