import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/scan/route";
import sample from "@/fixtures/demo-result.json";
import { fakes } from "@/lib/fakes";

const SAFETY_LINE =
  "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.";

const send = (body: BodyInit, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost/api/scan", { method: "POST", body, headers }));
const askForSample = () =>
  send(JSON.stringify({ sample: true }), { "content-type": "application/json" });

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "1");
  fakes.reset();
});

test("returns a ready-made result for the built-in sample, marked Demo", async () => {
  const response = await askForSample();

  expect(response.status).toBe(200);
  const { demo, label, prescription } = await response.json();
  expect({ demo, label }).toEqual({ demo: true, label: "Demo" });
  expect(prescription).toMatchObject({ status: "ready", safetyLine: SAFETY_LINE });
  expect(prescription.medicines.length).toBeGreaterThan(0);
  expect(fakes.sarvamCalls()).toEqual([]);
});

test("gives every value read from the paper a state, the when-needed flag and line included", async () => {
  const { prescription } = await (await askForSample()).json();

  for (const medicine of prescription.medicines) {
    expect(medicine.whenNeeded).toEqual({ value: false, state: "ok" });
    expect(medicine.originalLine).toEqual({ value: expect.any(String), state: "ok" });
  }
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
  ["a photo upload that also claims to be the sample", () => upload({ sample: "true" })],
  ["a raw photo", () => send(photo, { "content-type": "image/jpeg" })],
  [
    "JSON carrying a photo alongside the sample flag",
    () =>
      send(JSON.stringify({ sample: true, photo: "/9j/" }), { "content-type": "application/json" }),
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
    body: JSON.stringify({ sample: true }),
    headers: { "content-type": "application/json" },
  });

  await expect(route.POST(request)).rejects.toThrow();
  vi.doUnmock("@/fixtures/demo-result.json");
});
