import { beforeEach, expect, test, vi } from "vitest";
import { GET } from "@/app/api/demo/route";
import { POST } from "@/app/api/scan/route";
import sample from "@/fixtures/demo-result.json";
import { fakes } from "@/lib/fakes";

// `connection()` only works inside a running Next server.
vi.mock("next/server", () => ({ connection: async () => {} }));

const SAFETY_LINE =
  "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.";

const send = (body: BodyInit, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost/api/scan", { method: "POST", body, headers }));
const askForSample = (sample: unknown = "clear") =>
  send(JSON.stringify({ sample }), { "content-type": "application/json" });
const demoResult = async (sample: string) => (await askForSample(sample)).json();

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "1");
  fakes.reset();
});

test.each(["clear", "unclear", "bill"])("serves the %s result marked Demo, with no Sarvam call", async (sample) => {
  const response = await askForSample(sample);

  expect(response.status).toBe(200);
  const { demo, label, prescription } = await response.json();
  expect({ demo, label }).toEqual({ demo: true, label: "Demo" });
  expect(prescription.safetyLine).toBe(SAFETY_LINE);
  expect(fakes.sarvamCalls()).toEqual([]);
});

type Read = { value: unknown; state: string };
type Line = Record<string, Read> & { boxes: Read };

/** The values written on the paper that the patient is asked to check. */
const unsure = (medicines: Line[]) =>
  medicines.flatMap((medicine) =>
    Object.entries(medicine)
      .filter(([, field]) => field?.state === "check")
      .map(([name]) => name),
  );

test("the good prescription is read with nothing to check", async () => {
  const { prescription } = await demoResult("clear");

  expect(prescription.status).toBe("ready");
  expect(prescription.medicines.length).toBeGreaterThan(0);
  expect(unsure(prescription.medicines)).toEqual([]);
});

test("the unclear one has exactly one field that is not clear, and no number for it", async () => {
  const { prescription } = await demoResult("unclear");

  expect(prescription.status).toBe("ready");
  expect(unsure(prescription.medicines)).toEqual(["days"]);
  const line: Line = prescription.medicines.find((medicine: Line) => medicine.days.state === "check");
  expect(line.days.value).toBeNull();
  expect(line.spokenSentence).toContain("number of days is not clear");
});

test("the pharmacy bill is stopped, and no medicines appear", async () => {
  const { prescription } = await demoResult("bill");

  expect(prescription).toMatchObject({
    status: "rejected",
    summary: "This looks like a pharmacy bill.",
    medicines: [],
  });
});

test.each(["1", "0"])("says whether demo mode is on when DEMO_MODE is %j", async (value) => {
  vi.stubEnv("DEMO_MODE", value);

  const response = await GET();

  expect(await response.json()).toEqual({ demo: value === "1" });
});

test.each([true, "other"])("has no result for a sample called %j", async (sample) => {
  const response = await askForSample(sample);

  expect(await response.json()).not.toHaveProperty("prescription");
});

const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], "mine.jpg", { type: "image/jpeg" });
const upload = (fields: Record<string, string> = {}) => {
  const form = new FormData();
  form.set("file", photo);
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return send(form);
};

test.each([
  ["a photo upload", () => upload()],
  ["a photo upload that also claims to be the sample", () => upload({ sample: "clear" })],
  ["a raw photo", () => send(photo, { "content-type": "image/jpeg" })],
  [
    "JSON carrying a photo alongside the sample flag",
    () =>
      send(JSON.stringify({ sample: "clear", photo: "/9j/" }), { "content-type": "application/json" }),
  ],
])("never answers %s with sample medicines", async (_name, request) => {
  const response = await request();

  const body = await response.json();
  expect(body).not.toHaveProperty("prescription");
  expect(body).not.toHaveProperty("demo");
});

test.each(["", "0"])("has no sample when DEMO_MODE is %j", async (value) => {
  vi.stubEnv("DEMO_MODE", value);

  const response = await askForSample();

  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "not_found" });
});

test("limits the sample like any other scan", async () => {
  for (let i = 0; i < 10; i += 1) await askForSample();

  expect((await askForSample()).status).toBe(429);
});

test("does not serve a ready-made result that is not the expected shape", async () => {
  vi.resetModules();
  vi.doMock("@/fixtures/demo-result.json", () => ({
    default: { ...sample, medicines: [{ name: "Amoxicillin" }] },
  }));
  const route = await import("@/app/api/scan/route");

  const request = new Request("http://localhost/api/scan", {
    method: "POST",
    body: JSON.stringify({ sample: "clear" }),
    headers: { "content-type": "application/json" },
  });

  await expect(route.POST(request)).rejects.toThrow();
  vi.doUnmock("@/fixtures/demo-result.json");
});
