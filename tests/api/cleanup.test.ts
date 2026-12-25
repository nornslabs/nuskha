import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as cleanupRoute } from "@/app/api/cleanup/route";
import { hashSecret } from "@/lib/access";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import { aMedicine, aPrescription, aShareLink } from "../contract/records";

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

test("purges prescriptions older than 24h and share links past 48h while keeping fresh items", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-27T12:00:00.000Z"));

  const expiredMed = { ...aMedicine("Aspirin"), clipPath: "prescriptions/old-rx/clip-0.wav" };
  const oldRx = aPrescription({
    id: "old-rx",
    createdAt: "2026-12-26T11:59:00.000Z", // > 24h old
    secretHash: hashSecret("s1"),
    photoPath: "prescriptions/old-rx/photo.jpg",
    medicines: [expiredMed],
  });
  await fakeServices.database.savePrescription(oldRx);
  await fakeServices.storage.save(oldRx.photoPath!, new Uint8Array([1]), "image/jpeg");
  await fakeServices.storage.save(expiredMed.clipPath, new Uint8Array([2]), "audio/wav");

  const freshRx = aPrescription({
    id: "fresh-rx",
    createdAt: "2026-12-27T10:00:00.000Z", // 2h old
    secretHash: hashSecret("s2"),
    photoPath: "prescriptions/fresh-rx/photo.jpg",
    medicines: [aMedicine("Metformin")],
  });
  await fakeServices.database.savePrescription(freshRx);
  await fakeServices.storage.save(freshRx.photoPath!, new Uint8Array([3]), "image/jpeg");

  const expiredShare = {
    ...aShareLink("fresh-rx"),
    token: "expired-share-token-22chars",
    audioPath: "prescriptions/fresh-rx/share-expired.m4a",
    expiresAt: "2026-12-27T11:00:00.000Z", // already expired
  };
  const activeShare = {
    ...aShareLink("fresh-rx"),
    token: "active-share-token-22chars",
    audioPath: "prescriptions/fresh-rx/share-active.m4a",
    expiresAt: "2026-12-29T11:00:00.000Z", // still valid
  };
  await fakeServices.database.saveShareLink(expiredShare);
  await fakeServices.database.saveShareLink(activeShare);
  await fakeServices.storage.save(expiredShare.audioPath, new Uint8Array([4]), "audio/mp4");
  await fakeServices.storage.save(activeShare.audioPath, new Uint8Array([5]), "audio/mp4");

  const res = await cleanupRoute(
    new Request("http://localhost/api/cleanup", {
      headers: { authorization: "Bearer cron-secret-value" },
    }),
  );

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    deletedPrescriptions: 1,
    deletedShareLinks: 1,
    deletedFiles: 3, // old photo + old clip + expired share m4a
  });

  expect(await fakeServices.database.findPrescription("old-rx")).toBeNull();
  expect(await fakeServices.database.findPrescription("fresh-rx")).not.toBeNull();
  expect(await fakeServices.database.findShareLink(expiredShare.token)).toBeNull();
  expect(await fakeServices.database.findShareLink(activeShare.token)).not.toBeNull();
  expect(state.files.has("prescriptions/fresh-rx/photo.jpg")).toBe(true);
  expect(state.files.has(activeShare.audioPath)).toBe(true);
  expect(state.files.has("prescriptions/old-rx/photo.jpg")).toBe(false);
  expect(state.files.has(expiredShare.audioPath)).toBe(false);
});
