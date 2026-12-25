import { beforeEach, expect, test, vi } from "vitest";
import { POST as explainRoute } from "@/app/api/scan/[id]/explain/route";
import { POST as shareRoute } from "@/app/api/scan/[id]/share/route";
import { POST as speechRoute } from "@/app/api/scan/[id]/speech/route";
import { GET as sharedPage } from "@/app/s/[token]/route";
import { hashSecret } from "@/lib/access";
import { SAFETY_LINE_BY_LANGUAGE } from "@/lib/explain/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import { aMedicine, aPrescription } from "../contract/records";

const secret = "patient-device-secret";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  fakes.reset();
});

async function explained() {
  const prescription = aPrescription({
    secretHash: hashSecret(secret),
    language: "en-IN",
    medicines: [aMedicine("Aspirin")],
    status: "ready",
    explanationSummary: null,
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
      partial: false,
      lastProgressAt: new Date().toISOString(),
    },
  });
  await explain(prescription.id, "en-IN");
  return prescription.id;
}

function post(path: string, body: unknown, deviceSecret: string) {
  return new Request(`http://localhost/api/scan/${path}`, {
    method: "POST",
    headers: {
      "x-real-ip": "203.0.113.54",
      "x-prescription-secret": deviceSecret,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });
const explain = (id: string, language: unknown, deviceSecret = secret) =>
  explainRoute(post(`${id}/explain`, { language }, deviceSecret), context(id));
const calls = (wanted: string) => fakes.sarvamCalls().filter(({ operation }) => operation === wanted);
const HINDI = /[\u0900-\u097F]/;

test("explains again in the new language without reading the photo, and speaks it", async () => {
  const id = await explained();
  const before = fakes.sarvamCalls().length;

  const response = await explain(id, "hi-IN");
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result).toMatchObject({ language: "hi-IN", safetyLine: SAFETY_LINE_BY_LANGUAGE["hi-IN"], cached: false });
  expect(result.summary).toMatch(HINDI);
  expect(result.medicines[0].spokenSentence).toMatch(HINDI);
  expect(fakes.sarvamCalls().slice(before).map(({ operation }) => operation)).toEqual(["chat", "chat"]);

  await speechRoute(post(`${id}/speech`, { clip: "safety" }, secret), context(id));
  expect(calls("speak").at(-1)?.request).toMatchObject({ language_code: "hi-IN" });

  // Kept, so asking again costs nothing.
  expect(await (await explain(id, "hi-IN")).json()).toMatchObject({ language: "hi-IN", cached: true });
});

test("does not change the language without the device secret", async () => {
  const id = await explained();

  expect((await explain(id, "hi-IN", "wrong-secret")).status).toBe(404);
  expect(await (await explain(id, "en-IN")).json()).toMatchObject({ language: "en-IN", cached: true });
});

test("refuses a language it does not have", async () => {
  const id = await explained();

  expect((await explain(id, "fr-FR")).status).toBe(400);
});

test("stops family links that play the old language", async () => {
  const id = await explained();
  const links = [];
  for (const person of ["Mom", "Dad"]) {
    links.push(await (await shareRoute(post(`${id}/share`, { person }, secret), context(id))).json());
  }

  await explain(id, "hi-IN");

  for (const { token } of links) {
    const page = await sharedPage(
      new Request(`http://localhost/s/${token}?audio=1`),
      { params: Promise.resolve({ token }) },
    );
    expect(page.status).toBe(404);
  }
});

test("gives out none of the old language while another request is writing", async () => {
  const id = await explained();
  await fakeServices.database.claimScanStep(id, "another-request", 90);

  // Back to English too: it must wait, or the other request would overwrite it.
  for (const language of ["hi-IN", "en-IN"]) {
    const meanwhile = await explain(id, language);
    expect(meanwhile.status).toBe(202);
    expect(await meanwhile.json()).toMatchObject({
      summary: null,
      safetyLine: null,
      medicines: [{ spokenSentence: null }],
    });
  }
});

test("makes the family audio again in the new language, with or without a link", async () => {
  const id = await explained();
  const familyAudio = (person: string) =>
    shareRoute(post(`${id}/share`, { person }, secret), context(id));
  // Built for two people, as the sheet does before anything is sent.
  await familyAudio("Mom");
  await familyAudio("Dad");

  await explain(id, "hi-IN");
  const before = calls("speak").length;
  await familyAudio("Mom");

  const spoken = calls("speak").slice(before);
  expect(spoken).toHaveLength(3);
  for (const { request } of spoken) expect(request).toMatchObject({ language_code: "hi-IN" });
});
