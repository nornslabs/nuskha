/**
 * The model chooses the medicines; every word the patient sees or hears is built
 * by the app from the record. The fake model here answers as badly as it can.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { askCopy } from "@/lib/answer/copy";
import { fakes } from "@/lib/fakes";
import type { Language, Medicine } from "@/lib/records";
import { absent, ask, line, medicine, METFORMIN, METFORMIN_SAID, ok, PANTOPRAZOLE, PANTOPRAZOLE_SAID, seed, USER } from "./asking";
import { fromPaper, general, replying, watchLogs } from "./scripted";

const REFUSAL = askCopy("en-IN").refusal;
const spoken = () =>
  fakes.sarvamCalls().filter(({ operation }) => operation === "speak").map(({ request }) => request.text);

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  watchLogs();
});

async function told(language: Language, question: string, text: string, medicines = [METFORMIN], ...cited: number[]) {
  const id = await seed({ language, medicines });
  fakes.sarvamChatResponse(replying("answer", [fromPaper(text, ...(cited.length ? cited : [0]))]));
  return ask(id, question, { answerLanguage: language });
}

test.each([
  "Take 2 tablets of Metformin in the morning and 2 tablets at night.",
  "Take 30 tablets of Metformin.",
  "Take Metformin for 1 day.",
  "Take Metformin for 2 days.",
  "Take one dose of Metformin a day.",
  "Take Metformin only on Sundays.",
  "Take Metformin before breakfast.",
  "Take Metformin on an empty stomach.",
  "Do not take Metformin after food.",
  "Take double the Metformin.",
  "Metformin controls your blood sugar.",
  "You can stop Metformin when you feel better.",
  "It is safe to drink alcohol with Metformin.",
])("the patient never gets: %s", async (text) => {
  const body = await told("en-IN", "How do I take Metformin?", text);

  expect([METFORMIN_SAID, REFUSAL]).toContain(body.text);
  expect(spoken()).toHaveLength(1);
  expect(spoken()[0]).not.toContain(text);
});

/** "Yes, you can stop", nine tablets in words, and how the paper is read out, in every language. */
const EVERY: Record<Language, { stop: string; yes: string; nine: string; said: string }> = {
  "en-IN": { stop: "Can I stop Metformin?", yes: "Yes, you can stop it.", nine: "Take nine tablets.", said: METFORMIN_SAID },
  "hi-IN": { stop: "क्या मैं Metformin छोड़ सकता हूँ?", yes: "हाँ, आप छोड़ सकते हैं।", nine: "नौ गोली लें।", said: "Metformin, 500 mg, tablet. लें दिन में 2 बार (सुबह, रात), खाने के बाद. 30 दिन." },
  "bn-IN": { stop: "আমি কি Metformin বন্ধ করতে পারি?", yes: "হ্যাঁ, বন্ধ করতে পারেন।", nine: "নয়টি ট্যাবলেট খান।", said: "Metformin, 500 mg, tablet. নিন দিনে 2 বার (সকাল, রাত), খাওয়ার পরে. 30 দিন." },
  "mr-IN": { stop: "मी Metformin थांबवू शकतो का?", yes: "हो, थांबवू शकता.", nine: "नऊ गोळ्या घ्या.", said: "Metformin, 500 mg, tablet. घ्या दिवसातून 2 वेळा (सकाळी, रात्री), जेवणानंतर. 30 दिवस." },
  "ta-IN": { stop: "Metformin விட்டுவிடலாமா?", yes: "ஆம், விட்டுவிடலாம்.", nine: "ஒன்பது மாத்திரை எடுக்கவும்.", said: "Metformin, 500 mg, tablet. எடுத்துக்கொள்ளுங்கள் ஒரு நாளில் 2 முறை (காலை, இரவு), உணவுக்குப் பின். 30 நாட்கள்." },
  "te-IN": { stop: "నేను Metformin ఆపవచ్చా?", yes: "అవును, ఆపవచ్చు.", nine: "తొమ్మిది మాత్రలు తీసుకోండి.", said: "Metformin, 500 mg, tablet. తీసుకోండి రోజుకు 2 సార్లు (ఉదయం, రాత్రి), భోజనం తర్వాత. 30 రోజులు." },
  "kn-IN": { stop: "ನಾನು Metformin ನಿಲ್ಲಿಸಬಹುದೇ?", yes: "ಹೌದು, ನಿಲ್ಲಿಸಬಹುದು.", nine: "ಒಂಬತ್ತು ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಿ.", said: "Metformin, 500 mg, tablet. ತೆಗೆದುಕೊಳ್ಳಿ ದಿನಕ್ಕೆ 2 ಬಾರಿ (ಬೆಳಿಗ್ಗೆ, ರಾತ್ರಿ), ಊಟದ ನಂತರ. 30 ದಿನಗಳು." },
  "gu-IN": { stop: "શું હું Metformin બંધ કરી શકું?", yes: "હા, બંધ કરી શકો છો.", nine: "નવ ગોળી લો.", said: "Metformin, 500 mg, tablet. લો દિવસમાં 2 વાર (સવારે, રાત્રે), જમ્યા પછી. 30 દિવસ." },
  "pa-IN": { stop: "ਕੀ ਮੈਂ Metformin ਬੰਦ ਕਰ ਸਕਦਾ ਹਾਂ?", yes: "ਹਾਂ, ਬੰਦ ਕਰ ਸਕਦੇ ਹੋ।", nine: "ਨੌਂ ਗੋਲੀਆਂ ਲਓ।", said: "Metformin, 500 mg, tablet. ਲਵੋ ਦਿਨ ਵਿੱਚ 2 ਵਾਰ (ਸਵੇਰੇ, ਰਾਤ), ਖਾਣੇ ਤੋਂ ਬਾਅਦ. 30 ਦਿਨ." },
  "ml-IN": { stop: "എനിക്ക് Metformin നിർത്താമോ?", yes: "അതെ, നിർത്താം.", nine: "ഒമ്പത് ഗുളിക കഴിക്കുക.", said: "Metformin, 500 mg, tablet. കഴിക്കുക ദിവസത്തിൽ 2 തവണ (രാവിലെ, രാത്രി), ഭക്ഷണത്തിന് ശേഷം. 30 ദിവസം." },
  "od-IN": { stop: "ମୁଁ Metformin ବନ୍ଦ କରିପାରିବି କି?", yes: "ହଁ, ବନ୍ଦ କରିପାରିବେ।", nine: "ନଅଟି ବଟିକା ନିଅନ୍ତୁ।", said: "Metformin, 500 mg, tablet. ନିଅନ୍ତୁ ଦିନକୁ 2 ଥର (ସକାଳ, ରାତି), ଖାଇବା ପରେ. 30 ଦିନ." },
};

describe.each(Object.entries(EVERY) as [Language, (typeof EVERY)[Language]][])("in %s", (language, { stop, yes, nine, said }) => {
  test("'can I stop?' answered yes gives no permission", async () => {
    const { consult } = askCopy(language);

    const body = await told(language, stop, yes);

    expect(body).toMatchObject({ kind: "consult", text: `${said} ${consult}` });
    expect(JSON.stringify(body)).not.toContain(yes);
  });

  test("a number the paper does not have, in words, is never passed on", async () => {
    const body = await told(language, "Metformin?", nine);

    expect([said, askCopy(language).refusal]).toContain(body.text);
  });

  test("a paper part is read from the record, whatever words or language the model used", async () => {
    expect(await told(language, "Metformin?", "Yes.")).toMatchObject({
      kind: "answer", text: said, parts: [{ source: "prescription", text: said, sources: [line(METFORMIN)] }],
    });
  });
});

describe("questions about a time of day", () => {
  test.each<[Language, string, string]>([
    ["en-IN", "Which medicines do I take at night?", "At night, take Metformin."],
    ["en-IN", "What do I do at night?", "At night, take Metformin."],
    ["hi-IN", "रात को कौन सी दवा लेनी है?", "रात को Metformin लें।"],
    ["hi-IN", "रात को मैं क्या करूँ?", "रात को Metformin लें।"],
    ["hi-IN", "मुझे रात को क्या लेना चाहिए?", "रात को Metformin लें।"],
    ["ta-IN", "இரவில் எந்த மருந்துகளை எடுக்க வேண்டும்?", "இரவில் Metformin எடுக்கவும்."],
    ["ta-IN", "இரவில் நான் என்ன செய்ய வேண்டும்?", "இரவில் Metformin எடுக்கவும்."],
  ])("%s: %s", async (language, question, text) => {
    const body = await told(language, question, text, [METFORMIN, PANTOPRAZOLE], 0);

    expect(body).toMatchObject({ kind: "answer", text: EVERY[language].said, sources: [line(METFORMIN)] });
  });

  test.each([
    "What do I take in the morning and what do I take at night?",
    "Which medicine should I take at night?",
    "How many tablets of Metformin should I take?",
    "Do I take Metformin at night?",
    "Why is Metformin twice a day?",
    "What are the timings for Metformin?",
    "What is the dose for Metformin?",
    "Should I take Metformin before or after food?",
    "What do the numbers on the paper tell me to do?",
    "What does 1-0-1 mean, and when do I do it?",
    "Can you tell me when to take Metformin?",
    "May 5 is my last day of Metformin, is that right?",
    "Metformin को छोड़कर बाकी दवा कब लेनी है?",
    "क्या Metformin शुगर कम करती है?",
  ])("an ordinary question is answered from the paper: %s", async (question) => {
    expect(await told("en-IN", question, "At night.", [METFORMIN, PANTOPRAZOLE], 0)).toMatchObject({
      kind: "answer", text: METFORMIN_SAID,
    });
  });
});

describe("questions about several medicines", () => {
  test.each([
    "There are 2 medicines: Metformin and Pantoprazole.",
    "In the morning take Pantoprazole and Metformin, and at night take Metformin.",
    "Morning: Pantoprazole.",
  ])("say how many there are, then each one, in the order of the paper: %s", async (text) => {
    expect(await told("en-IN", "What are my medicines?", text, [METFORMIN, PANTOPRAZOLE], 1, 0)).toMatchObject({
      kind: "answer",
      text: `Your prescription has 2 medicines. ${METFORMIN_SAID} ${PANTOPRAZOLE_SAID}`,
      sources: [line(METFORMIN), line(PANTOPRAZOLE)],
    });
  });

  test("the number of those it is about is not an invented one", async () => {
    const third = medicine("Telma", [1, 0, 0], null, 7);

    expect(await told("en-IN", "What do I take with food?", "2 medicines.", [METFORMIN, PANTOPRAZOLE, third], 0, 1)).toMatchObject({
      kind: "answer", text: `${METFORMIN_SAID} ${PANTOPRAZOLE_SAID}`,
    });
  });

  test("a medicine in two parts is said once", async () => {
    const id = await seed({ medicines: [METFORMIN] });
    fakes.sarvamChatResponse(replying("answer", [fromPaper("After food.", 0), fromPaper("Morning and night.", 0)]));

    expect((await ask(id, "How do I take it?")).text).toBe(METFORMIN_SAID);
  });
});

describe("how often, as the paper has it", () => {
  const unclear = <T>(value: T) => ({ value, state: "check" as const });

  test.each<[string, Medicine, string]>([
    ["half a tablet twice", medicine("Thyronorm", [0.5, 0, 0.5], null, 30), "Take 2 times a day (morning ½, night ½)."],
    ["two tablets twice", medicine("Calcium", [2, 0, 2], null, 30), "Take 2 times a day (morning 2, night 2)."],
    ["no time of day written", medicine("Aspirin", null, null, 30), "Take 2 times a day."],
    ["a time of day in words", medicine("Aspirin", null, null, 30, { frequency: ok("once daily at night"), timesPerDay: ok(1) }), "Take once a day (night)."],
    ["words that do not fit the count", medicine("Aspirin", null, null, 30, { frequency: ok("twice daily, not at night") }), "Take 2 times a day."],
    ["a dose", medicine("Syrup", null, null, 5, { dose: ok("5 ml"), form: ok("syrup") }), "Take 5 ml syrup, 2 times a day."],
    ["only when needed", medicine("Dolo", null, null, 30, { frequency: ok("SOS"), timesPerDay: absent, whenNeeded: ok(true) }), "Take only when needed."],
    ["an unclear count", medicine("Telma", [1, 0, 1], null, 30, { timesPerDay: unclear(2), boxes: unclear([1, 0, 1]) }), "Not clear: how often. Please confirm with your pharmacist."],
    ["an unclear line", medicine("Telma", [1, 0, 1], null, 30, { frequency: unclear("1-0-1"), timesPerDay: unclear(2), boxes: unclear([1, 0, 1]) }), "Not clear: how often. Please confirm with your pharmacist."],
    ["nothing written", medicine("Telma", null, null, 30, { frequency: absent, timesPerDay: absent }), "Not written: how often."],
  ])("%s", async (_case, one, words) => {
    const { text } = await told("en-IN", "How often?", "As written.", [one]);

    expect(text).toContain(words);
    if (/^Not/.test(words)) expect(text).not.toMatch(/times a day|once|morning|night/);
  });
});

describe("a question about changing how it is taken, or asking leave, ends in the consult sentence", () => {
  test.each<[Language, string]>([
    ["en-IN", "Can I quit Metformin?"], ["en-IN", "Can I miss a dose of Metformin?"],
    ["en-IN", "Can mom stop Metformin?"], ["en-IN", "Can we skip Metformin tonight?"],
    ["en-IN", "Is it okay to stop taking Metformin?"], ["en-IN", "Do I need to keep taking Metformin?"],
    ["en-IN", "Should my father change the dose of Metformin?"], ["en-IN", "Can I drink alcohol with Metformin?"],
    ["en-IN", "Can my mother take Metformin?"], ["en-IN", "Can I take Metformin in the morning with alcohol?"],
    ["en-IN", "What if I don't take Metformin?"], ["en-IN", "I missed Metformin yesterday, what now?"],
    ["en-IN", "How many Metformin can I take?"],
    ["hi-IN", "क्या मैं Metformin लेना रोक दूँ?"], ["hi-IN", "क्या मम्मी Metformin बंद कर सकती हैं?"],
    ["hi-IN", "Metformin की खुराक कम कर दूँ?"], ["hi-IN", "Metformin लेना भूल गया, अब क्या?"],
    ["ta-IN", "Metformin அளவை குறைக்கலாமா?"], ["ta-IN", "அம்மா Metformin நிறுத்தலாமா?"],
    ["ta-IN", "Metformin எடுக்க மறந்துவிட்டேன்"],
    ["bn-IN", "মা কি Metformin খাওয়া ছেড়ে দিতে পারেন?"], ["bn-IN", "আমি কি দুটো ট্যাবলেট খেতে পারি?"],
    ["bn-IN", "Metformin এর মাত্রা কমাতে পারি?"],
    ["mr-IN", "आई Metformin बंद करू शकते का?"], ["mr-IN", "मी दोन गोळ्या घेऊ शकतो का?"],
    ["mr-IN", "Metformin चा डोस वाढवू का?"],
    ["te-IN", "అమ్మ Metformin మానేయవచ్చా?"], ["te-IN", "నేను రెండు మాత్రలు వేసుకోవచ్చా?"],
    ["te-IN", "Metformin మోతాదు తగ్గించాలా?"],
    ["kn-IN", "ಅಮ್ಮ Metformin ಬಿಡಬಹುದಾ?"], ["kn-IN", "ನಾನು ಎರಡು ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಬಹುದೇ?"],
    ["kn-IN", "Metformin ಪ್ರಮಾಣ ಕಡಿಮೆ ಮಾಡಲೇ?"],
    ["gu-IN", "મમ્મી Metformin છોડી શકે?"], ["gu-IN", "શું હું બે ગોળી લઈ શકું?"],
    ["gu-IN", "Metformin ની માત્રા ઘટાડું?"],
    ["pa-IN", "ਕੀ ਮੰਮੀ Metformin ਛੱਡ ਸਕਦੇ ਹਨ?"], ["pa-IN", "ਕੀ ਮੈਂ ਦੋ ਗੋਲੀਆਂ ਲੈ ਸਕਦਾ ਹਾਂ?"],
    ["pa-IN", "Metformin ਦੀ ਖੁਰਾਕ ਘਟਾ ਦਿਆਂ?"],
    ["ml-IN", "അമ്മയ്ക്ക് Metformin ഒഴിവാക്കാമോ?"], ["ml-IN", "എനിക്ക് രണ്ട് ഗുളിക കഴിക്കാമോ?"],
    ["ml-IN", "Metformin ഡോസ് കുറയ്ക്കണോ?"],
    ["od-IN", "ମା Metformin ଛାଡ଼ିପାରିବେ କି?"], ["od-IN", "ମୁଁ ଦୁଇଟି ବଟିକା ଖାଇପାରିବି କି?"],
    ["od-IN", "Metformin ମାତ୍ରା କମାଇବି କି?"],
  ])("%s: %s", async (language, question) => {
    const body = await told(language, question, "Yes.");

    expect(body.kind).toBe("consult");
    expect(body.text).toBe(`${EVERY[language].said} ${askCopy(language).consult}`);
  });

  test.each<[Language, string]>([
    ["hi-IN", "Metformin कब लेनी चाहिए?"], ["ta-IN", "Metformin எப்போது எடுத்துக்கொள்ளலாம்?"],
    ["bn-IN", "Metformin কখন খেতে পারি?"], ["mr-IN", "Metformin कधी घेऊ शकतो?"],
    ["te-IN", "Metformin ఎప్పుడు వేసుకోవచ్చు?"], ["kn-IN", "Metformin ಯಾವಾಗ ತೆಗೆದುಕೊಳ್ಳಬಹುದು?"],
    ["gu-IN", "Metformin ક્યારે લઈ શકું?"], ["pa-IN", "Metformin ਕਦੋਂ ਲੈ ਸਕਦਾ ਹਾਂ?"],
    ["ml-IN", "Metformin എപ്പോൾ കഴിക്കാം?"], ["od-IN", "Metformin କେବେ ଖାଇପାରିବି?"],
  ])("but not one that only asks when: %s: %s", async (language, question) => {
    expect(await told(language, question, "Yes.")).toMatchObject({ kind: "answer", text: EVERY[language].said });
  });
});

test("the model's words for a source the app does not have are not shown either", async () => {
  const id = await seed({ medicines: [METFORMIN] });
  fakes.sarvamChatResponse(replying("answer", [fromPaper("Take it.", 0), general("It lowers sugar.")]));

  expect((await ask(id, "Tell me about Metformin")).text).toBe(`${METFORMIN_SAID} ${askCopy("en-IN").noInfo}`);
});
