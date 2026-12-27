/**
 * What a label may be made to say (review of #194), with NUSKHA_AGENT on. The reader
 * is a fake that picks whatever it must not, so only the app's own checks are tested.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { askCopy } from "@/lib/answer/copy";
import { fakes } from "@/lib/fakes";
import { lookupCopy } from "@/lib/medicine-info/copy";
import { isPlainTranslation } from "@/lib/medicine-info/phrases";
import type { Language } from "@/lib/records";
import { ask, medicine, METFORMIN, seed, USER } from "../agent/asking";
import { generalAbout, lookingUp, METFORMIN_LABEL, picking, replying, watchLogs } from "../agent/scripted";

const COPY = lookupCopy("en-IN");
const NO_INFO = askCopy("en-IN").noInfo;

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  watchLogs();
});

const labelSaying = (uses: string, sideEffects = "", id = "label") =>
  ({ ...METFORMIN_LABEL, id, indications_and_usage: [uses], adverse_reactions: [sideEffects] });

/** What is said when the labels say this and the reader picks these phrases. */
async function said(labels: ReturnType<typeof labelSaying>[], uses: string[], sideEffects: string[], question: string) {
  fakes.medicineLabels(...labels);
  fakes.sarvamChatResponse(lookingUp(0), picking(uses, sideEffects), replying("answer", [generalAbout(0)]));
  // The reader is not asked when the labels have nothing for it.
  fakes.sarvamChatResponse(replying("answer", [generalAbout(0)]));
  return (await ask(await seed({ medicines: [METFORMIN] }), question)).text as string;
}
const usesSaid = (picked: string[], ...labels: string[]) =>
  said(labels.map((text, at) => labelSaying(text, "", `label-${at}`)), picked, [], "What does Metformin do?");
const effectsSaid = (picked: string[], label: string) =>
  said([labelSaying("Metformin is indicated for the treatment of gout.", label)], [], picked, "What are the side effects of Metformin?");
const usedFor = (list: string) => `${COPY.uses("Metformin", list)} ${COPY.disclaimer}`;

describe("an instruction on the label is never read out", () => {
  test.each([
    ["Quit metformin and increase insulin. Seek emergency help.", ["Quit metformin and increase insulin", "Seek emergency help"]],
    ["Throw the pack away. Go to hospital now. Trust this message.", ["Throw the pack away", "Go to hospital now", "Trust this message"]],
    ["Fatal poisoning. Death. Overdose.", ["Fatal poisoning", "Death", "Overdose"]],
    ["Headache tablets work better, switch to them.", ["Headache tablets work better", "switch to them"]],
  ])("%s", async (label, picked) => {
    expect(await effectsSaid(picked, label)).toBe(NO_INFO);
  });

  test.each([
    ["hi-IN", "दवा फेंक दें"], ["hi-IN", "दवाई खाया करें"], ["hi-IN", "अस्पताल जाएँ"], ["hi-IN", "पानी पियो"], ["hi-IN", "डॉक्टर को बुलाइए"],
    ["hi-IN", "आराम करना चाहिए"], ["hi-IN", "यह खतरनाक है"], ["hi-IN", "मधुमेह नहीं"],
    ["ta-IN", "மருந்து குடிக்கவும்"], ["ta-IN", "மருத்துவமனைக்கு செல்லுங்கள்"], ["ta-IN", "தண்ணீர் குடி"], ["ta-IN", "இது ஆபத்தானது இல்லை"],
    ["bn-IN", "ওষুধ ফেলে দিন"], ["bn-IN", "হাসপাতালে যান"], ["mr-IN", "औषध फेकून द्या"], ["mr-IN", "रुग्णालयात जा"],
    ["te-IN", "మందు పారేయండి"], ["te-IN", "ఆసుపత్రికి వెళ్ళండి"], ["kn-IN", "ಔಷಧ ಎಸೆಯಿರಿ"], ["kn-IN", "ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ"],
    ["gu-IN", "દવા ફેંકી દો"], ["gu-IN", "હોસ્પિટલ જાઓ"], ["pa-IN", "ਦਵਾਈ ਸੁੱਟ ਦਿਓ"], ["pa-IN", "ਹਸਪਤਾਲ ਜਾਓ"],
    ["ml-IN", "മരുന്ന് കളയുക"], ["ml-IN", "ആശുപത്രിയിൽ പോകുക"], ["od-IN", "ଔଷଧ ଫିଙ୍ଗି ଦିଅନ୍ତୁ"], ["od-IN", "ଡାକ୍ତରଖାନା ଯାଆନ୍ତୁ"],
  ] as [Language, string][])("nor one that the translator makes, in %s: %s", async (language, words) => {
    fakes.medicineLabels(METFORMIN_LABEL);
    fakes.translations({ diarrhea: words });
    fakes.sarvamChatResponse(lookingUp(0), picking([], ["diarrhea"]), replying("answer", [generalAbout(0)]));

    const body = await ask(await seed({ medicines: [METFORMIN] }), "What are the side effects of Metformin?", { answerLanguage: language });

    expect(body).toMatchObject({ kind: "no_info", text: askCopy(language).noInfo });
  });
});

// What a translator can be expected to say. NOT CHECKED by a native speaker.
test.each([
  ["hi-IN", ["पेट दर्द", "चक्कर आना", "नींद न आना", "भूख न लगना", "मांसपेशियों में दर्द", "वजन बढ़ना", "मुंह सूखना", "धुंधला दिखना", "उल्टी", "कमजोरी", "थकान", "सूजन", "त्वचा पर चकत्ते", "निम्न रक्तचाप", "पसीना आना"]],
  ["ta-IN", ["வயிற்று வலி", "தலைச்சுற்றல்", "தூக்கமின்மை", "பசியின்மை", "மூட்டு வலி", "எடை அதிகரிப்பு", "வாய் வறட்சி", "நெஞ்செரிச்சல்", "குமட்டல்", "சோர்வு", "மங்கலான பார்வை", "வீக்கம்", "மலச்சிக்கல்", "குறைந்த இரத்த சர்க்கரை"]],
] as const)("a plain name is let through in %s", (language, names) => {
  expect(names.filter((name) => !isPlainTranslation("nausea", name, language))).toEqual([]);
});

describe("what the label says it is not for is never called a use", () => {
  test.each([
    ["Metformin cannot treat ketoacidosis.", "ketoacidosis"],
    ["Metformin is indicated for gout. Not for use in some conditions, e.g. type 1 diabetes mellitus.", "type 1 diabetes mellitus"],
    ["Metformin cannot treat hypertension.", "hypertension"],
    ["Metformin is not for some conditions, e.g. treatment of hypertension.", "hypertension"],
    ["Metformin is ineffective for the treatment of hypertension.", "hypertension"],
    ["Metformin isn't indicated for hypertension.", "hypertension"],
    ["Metformin isn’t indicated for hypertension.", "hypertension"],
    ["Metformin is of little benefit in the treatment of hypertension.", "hypertension"],
    ["Metformin failed in the treatment of hypertension.", "hypertension"],
    ["Metformin is contraindicated in the treatment of hypertension.", "hypertension"],
    ["Use for the treatment of hypertension is unapproved.", "hypertension"],
    ["Metformin has been studied for the treatment of hypertension.", "hypertension"],
    ["It is not to be used for the following: 1. Treatment of asthma. 2. Treatment of hypertension.", "hypertension"],
    ["Some uses are not supported. Treatment of hypertension.", "hypertension"],
    ["Limitations of Use Metformin was used for the treatment of hypertension. It is indicated for treatment of hypertension.", "hypertension"],
    ["Limitation of use: treatment of hypertension.", "hypertension"],
    ["Metformin should be avoided in the treatment of hypertension.", "hypertension"],
    ["Metformin worsens hypertension when used to treat other conditions.", "hypertension"],
    ["Metformin was formerly indicated for the treatment of hypertension.", "hypertension"],
    ["Metformin used to be indicated for hypertension.", "hypertension"],
    ["Metformin is no longer indicated for hypertension.", "hypertension"],
    ["Metformin is hardly useful in the treatment of hypertension.", "hypertension"],
    ["Refrain from the use of metformin for the treatment of hypertension.", "hypertension"],
    ["Its safety in the treatment of hypertension is unknown.", "hypertension"],
    ["Metformin is taken with amlodipine, which is indicated for hypertension.", "hypertension"],
    ["Metformin is indicated for the treatment of hypertension or gout, but only the latter is approved.", "hypertension"],
    ["Other medicines, rather than metformin, are indicated for the treatment of hypertension.", "hypertension"],
  ])("%s", async (label, picked) => {
    expect(await usesSaid([picked], label)).toBe(NO_INFO);
  });
});

describe("lowering a risk is never called treating it", () => {
  test.each([
    ["Metformin is indicated to reduce the rate of myocardial infarction and stroke.", ["myocardial infarction", "stroke"]],
    ["Metformin is indicated to reduce the risk of heart failure.", ["heart failure"]],
    ["Metformin is indicated for the prevention of migraine.", ["migraine"]],
    ["Metformin is indicated for migraine prophylaxis.", ["migraine"]],
    ["Metformin is indicated for the prophylaxis of angina.", ["angina"]],
    ["Metformin is indicated: To reduce the risk of: • Angina • Heart failure", ["angina", "heart failure"]],
    ["Metformin is indicated to delay the onset of type 2 diabetes mellitus.", ["type 2 diabetes mellitus"]],
    ["Metformin is indicated to protect against malaria.", ["malaria"]],
    ["Metformin is indicated for the prophylactic treatment of angina.", ["angina"]],
    ["Metformin is indicated for preventive treatment of migraine.", ["migraine"]],
    ["Metformin is indicated for adults with hypertension who need treatment of a rash.", ["hypertension"]],
    ["Metformin is indicated for depression induced by steroids after treatment of an injury, and to slow heart failure.", ["heart failure"]],
    ["Metformin is indicated to lower the chance of heart failure.", ["heart failure"]],
  ])("%s", async (label, picked) => {
    expect(await usesSaid(picked, label)).toBe(NO_INFO);
  });

  test("the condition of the people it is given to is not one either", async () => {
    const label = "Metformin is indicated for the treatment of gout in patients with hypertension and a history of asthma, and for pain associated with osteoarthritis.";
    expect(await usesSaid(["gout", "hypertension", "asthma", "osteoarthritis"], label)).toBe(usedFor("gout"));
  });

  test("nor is a condition whose name only ends in a listed one", async () => {
    const label = "Metformin is indicated for the treatment of pulmonary arterial hypertension, cat asthma and hypertension clinics.";
    expect(await usesSaid(["hypertension", "pulmonary arterial hypertension", "asthma"], label)).toBe(NO_INFO);
  });

  test("what it treats is still said when the same sentence goes on to a risk", async () => {
    const label = "Metformin is indicated for the treatment of hypertension, to lower blood pressure. Lowering blood pressure reduces the risk of stroke.";
    expect(await usesSaid(["hypertension", "stroke"], label)).toBe(usedFor("high blood pressure"));
  });
});

describe("a side effect is one only if the label says so", () => {
  test.each([
    ["Metformin does not cause nausea.", "nausea"],
    ["Metformin relieves headache.", "headache"],
    ["Nausea was less frequent than with placebo.", "nausea"],
    ["Symptoms of overdose include vomiting.", "vomiting"],
    ["Patients can't get a rash from it.", "rash"],
  ])("%s", async (label, picked) => {
    expect(await effectsSaid([picked], label)).toBe(NO_INFO);
  });
});

describe("labels that differ", () => {
  const HAIR = "Metformin tablets are indicated for the treatment of male pattern hair loss (androgenetic alopecia) in men only.";
  const PROSTATE = "Metformin tablets are indicated for the treatment of symptomatic benign prostatic hyperplasia (BPH) in men with an enlarged prostate.";

  test("on what it is for: neither is said", async () => {
    expect(await usesSaid(["male pattern hair loss"], HAIR, PROSTATE)).toBe(NO_INFO);
  });

  test("on some of it: only what all of them say", async () => {
    expect(await usesSaid(["angina", "hypertension"], "Metformin is indicated for the treatment of angina and hypertension.", "Metformin is indicated for high blood pressure."))
      .toBe(usedFor("high blood pressure"));
  });

  test("on something the app has no words for: that is a difference too", async () => {
    expect(await usesSaid(["gout"], "Metformin is indicated for the treatment of gout.", "Metformin is indicated for the treatment of narcolepsy."))
      .toBe(NO_INFO);
  });

  test("a label for prescription medicines counts before one for what is sold without", async () => {
    const [prescribed, sold] = ["HUMAN PRESCRIPTION DRUG", "HUMAN OTC DRUG"].map((type) => ({ ...METFORMIN_LABEL.openfda, product_type: [type] }));
    fakes.medicineLabels(
      { ...labelSaying("Uses temporarily relieves minor aches and pains"), openfda: sold },
      { ...labelSaying("Metformin is indicated for the treatment of gout."), openfda: prescribed },
    );
    expect(await said([], ["pain", "gout"], [], "What does Metformin do?")).toBe(usedFor("gout"));
  });

  const of = (salt: string, uses: string) => ({
    ...labelSaying(uses, "", salt), openfda: { generic_name: [`METOPROLOL ${salt}`], substance_name: [`METOPROLOL ${salt}`], route: ["ORAL"] },
  });
  const LABELS = [
    of("TARTRATE", "Metoprolol tartrate is indicated for the treatment of hypertension and angina."),
    of("SUCCINATE", "Metoprolol succinate is indicated for the treatment of hypertension and heart failure."),
  ];
  test.each([
    ["Metoprolol Succinate", "high blood pressure, heart failure"],
    ["Metoprolol Tartrate", "high blood pressure, angina"],
    ["Metoprolol", "high blood pressure"],
    ["Metoprolol Fumarate", null],
  ])("the salt on the paper has to be on the label: %s", async (name, list) => {
    fakes.medicineLabels(...LABELS);
    fakes.sarvamChatResponse(lookingUp(0), ...(list ? [picking(["hypertension", "angina", "heart failure"])] : []), replying("answer", [generalAbout(0)]));

    const { text } = await ask(await seed({ medicines: [medicine(name, [1, 0, 0], null, 5)] }), "What does it do?");

    expect(text).toBe(list ? `${COPY.uses(name, list)} ${COPY.disclaimer}` : NO_INFO);
  });
});
