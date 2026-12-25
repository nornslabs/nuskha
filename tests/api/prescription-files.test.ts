import { createHash, randomUUID } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { GET } from "@/app/api/scan/[id]/files/[name]/route";
import { fakes, fakeServices } from "@/lib/fakes";
import { aPrescription } from "../contract/records";

const SECRET = "kept-on-the-device";
const PHOTO = new Uint8Array([9, 8, 7]);

const id = randomUUID();

function get(prescriptionId: string, name: string, secret: string | null = SECRET) {
  return GET(
    new Request(`http://app.test/api/scan/${prescriptionId}/files/${name}`, {
      headers: secret === null ? {} : { "x-prescription-secret": secret },
    }),
    { params: Promise.resolve({ id: prescriptionId, name }) },
  );
}

beforeEach(async () => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await fakeServices.database.savePrescription(
    aPrescription({ id, secretHash: createHash("sha256").update(SECRET).digest("hex") }),
  );
  await fakeServices.storage.save(`prescriptions/${id}/photo.jpg`, PHOTO, "image/jpeg");
});

test("serves a prescription's file to the device that holds its secret", async () => {
  const response = await get(id, "photo.jpg");

  expect(response.status).toBe(200);
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(PHOTO);
  expect(response.headers.get("content-type")).toBe("image/jpeg");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
});

test.each([
  ["no secret", () => get(id, "photo.jpg", null)],
  ["a wrong secret", () => get(id, "photo.jpg", "guess")],
  ["an unknown prescription", () => get(randomUUID(), "photo.jpg")],
  ["a file that is not there", () => get(id, "other.jpg")],
  ["a name that climbs out of the prescription", () => get(id, "..")],
  ["a name with a path in it", () => get(id, "../photo.jpg")],
])("answers the same not-found for %s", async (_case, request) => {
  const response = await request();

  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "not_found" });
});

test.each(["database", "storage"] as const)(
  "says it is unavailable, without detail, when the %s is down",
  async (service) => {
    fakes.fail(service, new Error("sk_live_123 refused"));

    const response = await get(id, "photo.jpg");

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(vi.mocked(console.error).mock.calls.flat().join(" ")).not.toContain("sk_live_123");
  },
);

test("limits how often one visitor may fetch files, before reading anything", async () => {
  for (let i = 0; i < 60; i += 1) expect((await get(id, "photo.jpg")).status).toBe(200);
  fakes.fail("storage");

  const response = await get(id, "photo.jpg");

  expect(response.status).toBe(429);
  expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
});
