import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as explainRoute } from "@/app/api/scan/[id]/explain/route";
import { POST as speechRoute } from "@/app/api/scan/[id]/speech/route";
import { hashSecret } from "@/lib/access";
import { fakeServices, fakes } from "@/lib/fakes";
import type { Language, Medicine } from "@/lib/records";
import { aMedicine, aPrescription } from "../contract/records";

const secret = "patient-device-secret";
const url = "http://localhost/api/scan";

async function readyPrescription(
  language: Language = "en-IN",
  medicine: Medicine = aMedicine("Aspirin"),
  doubt: { notSurePrescription?: boolean; partial?: boolean } = {},
) {
  const prescription = aPrescription({
    secretHash: hashSecret(secret),
    language,
    medicines: [medicine],
    status: "ready",
    explanationSummary: null,
    notSurePrescription: doubt.notSurePrescription ?? false,
  });
  await fakeServices.database.savePrescription(prescription);
  await fakeServices.database.createScanWorkflow({
    prescriptionId: prescription.id,
    state: {
      firstPageOnly: false,
      gateJobId: "gate",
      readJobId: "read",
      gateRequestKey: "gate-key",
      readRequestKey: "read-key",
      confirmedReadAnyway: false,
      partial: doubt.partial ?? false,
      lastProgressAt: new Date().toISOString(),
    },
  });
  return prescription.id;
}

function explainRequest(id: string, deviceSecret = secret) {
  return explainRoute(new Request(`${url}/${id}/explain`, {
    method: "POST",
    headers: { "x-real-ip": "203.0.113.74", "x-prescription-secret": deviceSecret },
  }), { params: Promise.resolve({ id }) });
}

function speechRequest(id: string, clip: unknown, pace = 1, deviceSecret = secret) {
  return speechRoute(new Request(`${url}/${id}/speech`, {
    method: "POST",
    headers: {
      "x-real-ip": "203.0.113.74",
      "x-prescription-secret": deviceSecret,
      "content-type": "application/json",
    },
    body: JSON.stringify({ clip, pace }),
  }), { params: Promise.resolve({ id }) });
}

function chatResponse(sentence: string) {
  return {
    id: "fake-explanation",
    created: 0,
    model: "sarvam-105b",
    object: "chat.completion" as const,
    choices: [{
      index: 0,
      finish_reason: "stop" as const,
      message: {
        role: "assistant" as const,
        content: JSON.stringify({
          summary: "Here is what your prescription says.",
          medicines: [{ name: "Aspirin", sentence }],
        }),
      },
    }],
  };
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  fakes.reset();
});

afterEach(() => vi.useRealTimers());

test("explains checked medicines once, preserving names and warning about uncertain fields", async () => {
  const id = await readyPrescription();
  fakes.sarvamChatResponse(chatResponse(
    "Aspirin 40 mg. Take one tablet twice a day after food for 30 days. The dose is unclear; please confirm with your pharmacist.",
  ));

  const response = await explainRequest(id);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    status: "ready",
    summary: "Here is what your prescription says.",
    safetyLine: "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
    medicines: [{
      name: { value: "Aspirin", state: "ok" },
      spokenSentence: "Aspirin 40 mg. Take one tablet twice a day after food for 30 days. The dose is unclear; please confirm with your pharmacist.",
    }],
  });

  const cached = await explainRequest(id);
  expect((await cached.json()).cached).toBe(true);
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "chat")).toHaveLength(1);
});

test("retries a safety failure once, then falls back to checked fields", async () => {
  const id = await readyPrescription();
  fakes.sarvamChatResponse(
    chatResponse("Aspirin prevents heart attacks. Take 5 tablets daily."),
    chatResponse("Aspirin prevents heart attacks. Take 5 tablets daily."),
  );

  const result = await (await explainRequest(id)).json();
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "chat")).toHaveLength(2);
  expect(result.medicines[0].spokenSentence).not.toContain("prevents heart attacks");
  expect(result.medicines[0].spokenSentence).not.toContain("5 tablets");
  expect(result.medicines[0].spokenSentence).toContain("Aspirin");
});

const UNSUPPORTED_WRITTEN_NUMBERS: Array<[Language, string, string]> = [
  ["en-IN", "Aspirin 40 mg. Take it for seven days. The dose is unclear; confirm with your pharmacist.", "seven"],
  ["hi-IN", "Aspirin 40 mg लें। सात दिन तक लें। खुराक स्पष्ट नहीं; फार्मासिस्ट से पुष्टि करें।", "सात"],
  ["ta-IN", "Aspirin 40 mg. ஏழு நாட்கள் எடுத்துக்கொள்ளுங்கள். அளவு தெளிவாக இல்லை; மருந்தாளரிடம் உறுதிப்படுத்துங்கள்.", "ஏழு"],
];

test.each(UNSUPPORTED_WRITTEN_NUMBERS)("rejects an unsupported number word in %s and uses fixed copy", async (language, sentence, numberWord) => {
  const id = await readyPrescription(language);
  fakes.sarvamChatResponse(chatResponse(sentence), chatResponse(sentence));

  const result = await (await explainRequest(id)).json();
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "chat")).toHaveLength(2);
  expect(result.medicines[0].spokenSentence).not.toContain(numberWord);
});

test("rejects a compound English number even when its component numbers occur elsewhere", async () => {
  const medicine: Medicine = {
    ...aMedicine("Aspirin"),
    days: { value: 20, state: "ok" },
    otherInstructions: { value: "Use 5 ml with water", state: "ok" },
  };
  const id = await readyPrescription("en-IN", medicine);
  const sentence = "Aspirin 40 mg. Take it for twenty-five days. The dose is unclear; confirm with your pharmacist.";
  fakes.sarvamChatResponse(chatResponse(sentence), chatResponse(sentence));

  const result = await (await explainRequest(id)).json();
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "chat")).toHaveLength(2);
  expect(result.medicines[0].spokenSentence).not.toContain("twenty-five");
});

const SUPPORTED_WRITTEN_NUMBERS: Array<[Language, string]> = [
  ["en-IN", "Aspirin 40 mg. Take two tablets twice a day after food for thirty days. The dose is unclear; confirm with your pharmacist."],
  ["hi-IN", "Aspirin 40 mg. दिन में दो बार खाने के बाद तीस दिन तक लें। खुराक स्पष्ट नहीं; फार्मासिस्ट से पुष्टि करें।"],
  ["ta-IN", "Aspirin 40 mg. ஒரு நாளில் இரண்டு முறை உணவுக்குப் பின் எடுத்துக்கொள்ளுங்கள்; முப்பது நாட்கள். அளவு தெளிவாக இல்லை; மருந்தாளரிடம் உறுதிப்படுத்துங்கள்."],
];

test.each(SUPPORTED_WRITTEN_NUMBERS)("accepts number words that match checked numeric values in %s", async (language, sentence) => {
  const id = await readyPrescription(language);
  fakes.sarvamChatResponse(chatResponse(sentence));

  const result = await (await explainRequest(id)).json();
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "chat")).toHaveLength(1);
  expect(result.medicines[0].spokenSentence).toBe(sentence);
});

test("speaks cached clips and includes pace and language in the cache key", async () => {
  const id = await readyPrescription("hi-IN");
  fakes.sarvamChatResponse(chatResponse(
    "Aspirin (40 mg). Take one tablet 2 times a day after food for 30 days. खुराक स्पष्ट नहीं; कृपया फार्मासिस्ट से पुष्टि करें।",
  ));
  await explainRequest(id);

  const first = await speechRequest(id, { kind: "medicine", index: 0 }, 1.2);
  expect(first.status).toBe(200);
  expect(Buffer.from(await first.arrayBuffer()).toString()).toBe("fake-wav");
  const cached = await speechRequest(id, { kind: "medicine", index: 0 }, 1.2);
  expect(cached.status).toBe(200);
  const slower = await speechRequest(id, { kind: "medicine", index: 0 }, 0.8);
  expect(slower.status).toBe(200);

  const calls = fakes.sarvamCalls().filter(({ operation }) => operation === "speak");
  expect(calls).toHaveLength(2);
  expect(calls.map(({ request }) => request.pace)).toEqual([1.2, 0.8]);
  expect(calls[0].request).toMatchObject({
    language_code: "hi-IN",
    speaker: "ritu_hi_medical",
    model: "bulbul:v4-flash",
    output_audio_codec: "wav",
  });
  expect(calls[0].request.text).toBe(
    "Aspirin 40 milligram. Take one tablet 2 times a day after food for 30 days. खुराक स्पष्ट नहीं; कृपया फार्मासिस्ट से पुष्टि करें।",
  );
});

test("does not expose explanations or synthesize audio without the device secret", async () => {
  const id = await readyPrescription();
  expect((await explainRequest(id, "wrong-secret")).status).toBe(404);
  expect((await speechRequest(id, "summary", 1, "wrong-secret")).status).toBe(404);
  expect(fakes.sarvamCalls()).toEqual([]);
});

test("does not synthesize the same clip while another request holds its cache lease", async () => {
  const id = await readyPrescription();
  fakes.sarvamChatResponse(chatResponse(
    "Aspirin 40 mg. Take one tablet twice a day after food for 30 days. The dose is unclear; please confirm with your pharmacist.",
  ));
  await explainRequest(id);

  fakes.hang("sarvam");
  const first = speechRequest(id, { kind: "medicine", index: 0 });
  for (let tick = 0; tick < 20 && fakes.sarvamCalls().filter(({ operation }) => operation === "speak").length === 0; tick += 1) {
    await Promise.resolve();
  }
  const second = await speechRequest(id, { kind: "medicine", index: 0 });
  expect(second.status).toBe(202);
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "speak")).toHaveLength(1);
  fakes.unhang("sarvam");
  expect((await first).status).toBe(200);
});

test.each([
  { notSurePrescription: true, partial: false },
  { notSurePrescription: false, partial: true },
])("tells the app what to warn about, on a new and a kept explanation: %o", async (doubt) => {
  fakes.sarvamChatResponse(chatResponse("Take Aspirin."));
  const id = await readyPrescription("en-IN", aMedicine("Aspirin"), doubt);

  expect(await (await explainRequest(id)).json()).toMatchObject({ ...doubt, cached: false });
  expect(await (await explainRequest(id)).json()).toMatchObject({ ...doubt, cached: true });
});
