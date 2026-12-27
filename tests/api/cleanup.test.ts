import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as cleanupRoute } from "@/app/api/cleanup/route";
import { GET as getConversation } from "@/app/api/conversations/[id]/route";
import { GET as getPageImage } from "@/app/api/scan/[id]/pages/[index]/image/route";
import { GET as getScan } from "@/app/api/scan/[id]/route";
import { POST as createScan } from "@/app/api/scan/route";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import { aMedicine, aPrescription } from "../contract/records";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  vi.stubEnv("CRON_SECRET", "cron-secret-value");
  fakes.reset();
});

afterEach(() => vi.useRealTimers());

test("requires CRON_SECRET bearer token when configured", async () => {
  const res = await cleanupRoute(new Request("http://localhost/api/cleanup"));
  expect(res.status).toBe(401);
});

const HOUR = 60 * 60 * 1_000;

const cleanup = () =>
  cleanupRoute(
    new Request("http://localhost/api/cleanup", { headers: { authorization: "Bearer cron-secret-value" } }),
  );

/** Uploads a two-page paper as the signed-in patient. */
async function upload() {
  const page = async (width: number) => {
    const color = { r: 240, g: 242, b: 245 };
    const jpeg = await sharp({ create: { width, height: 100, channels: 3, background: color } }).jpeg().toBuffer();
    return new File([new Uint8Array(jpeg)], "page.jpg", { type: "image/jpeg" });
  };
  const form = new FormData();
  form.append("images[]", await page(150));
  form.append("images[]", await page(151));
  const res = await createScan(new Request("http://localhost/api/scan", { method: "POST", body: form }));
  return { status: res.status, body: await res.json() };
}

/** An upload that has been read, then left until its photo is due to go. */
async function readADayAgo() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-26T12:00:00.000Z"));
  const { body } = await upload();
  await fakeServices.database.savePrescription({
    ...(await fakeServices.database.findPrescription(body.id))!,
    status: "ready",
    medicines: [aMedicine("Metformin")],
    explanationSummary: "One medicine.",
  });
  vi.setSystemTime(Date.now() + 25 * HOUR);
  return body as { id: string; secret: string; conversationId: string };
}

test("reports what was deleted, and deletes a day-old prescription with no owner", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-27T12:00:00.000Z"));
  const id = "no-owner";
  const photoPath = `prescriptions/${id}/photo.jpg`;
  const clipPath = `prescriptions/${id}/clip-0.wav`;
  await fakeServices.database.savePrescription(
    aPrescription({ id, createdAt: "2026-12-26T11:59:00.000Z", photoPath, medicines: [{ ...aMedicine("Aspirin"), clipPath }] }),
  );
  await fakeServices.storage.save(photoPath, new Uint8Array([1]), "image/jpeg");
  await fakeServices.storage.save(clipPath, new Uint8Array([2]), "audio/wav");

  const res = await cleanup();

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    deletedPrescriptions: 1,
    deletedPhotos: 0,
    deletedShareLinks: 0,
    deletedFiles: 2,
  });
  expect(await fakeServices.database.findPrescription(id)).toBeNull();
  expect(state.files.size).toBe(0);
});

test("one scan that cannot be cleaned does not stop the others, and is logged by id and code only", async () => {
  const [stuck, other] = ["stuck", "other"].map((id) =>
    aPrescription({ id, status: "failed", createdAt: "2026-12-20T00:00:00.000Z", summary: "Aspirin" }),
  );
  await fakeServices.database.savePrescription(stuck);
  await fakeServices.database.savePrescription(other);
  const find = fakeServices.database.findPrescription;
  vi.spyOn(fakeServices.database, "findPrescription").mockImplementation(async (id) => {
    if (id === "stuck") throw Object.assign(new Error("Aspirin"), { code: "unexpected_shape" });
    return find(id);
  });
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});

  expect((await cleanup()).status).toBe(200);

  expect([...state.prescriptions.keys()]).toEqual(["stuck"]);
  expect(logged.mock.calls).toEqual([["cleanup: failed id=stuck (unexpected_shape)"]]);
});

test("a prescription opens after its photos have gone, and says so for each page", async () => {
  const { id, secret, conversationId } = await readADayAgo();
  await cleanup();

  const own = await getScan(
    new Request(`http://localhost/api/scan/${id}`, { headers: { "x-prescription-secret": secret } }),
    { params: Promise.resolve({ id }) },
  );
  const conversation = await getConversation(new Request(`http://localhost/api/conversations/${conversationId}`), {
    params: Promise.resolve({ id: conversationId }),
  });

  expect(own.status).toBe(200);
  expect(await own.json()).toMatchObject({
    status: "ready",
    explanation: { summary: "One medicine." },
    pages: [{ photo_deleted: true }, { photo_deleted: true }],
  });
  expect(conversation.status).toBe(200);
  expect((await conversation.json()).scans).toMatchObject([
    { id, explanationSummary: "One medicine.", pages: [{ photo_deleted: true }, { photo_deleted: true }] },
  ]);
});

test("a day-old photo is not served, even before the cleanup has run", async () => {
  const { id } = await readADayAgo();
  const image = () =>
    getPageImage(new Request(`http://localhost/api/scan/${id}/pages/1/image`), {
      params: Promise.resolve({ id, index: "1" }),
    });

  expect((await image()).status).toBe(404);

  vi.setSystemTime(Date.now() - 2 * HOUR);
  expect((await image()).status).toBe(200);
});

test("uploading the same paper after its photo has gone finds the earlier prescription", async () => {
  const { id } = await readADayAgo();
  await cleanup();

  const again = await upload();

  expect(again.status).toBe(200);
  expect(again.body).toMatchObject({ id, duplicate: true, status: "ready" });
});
