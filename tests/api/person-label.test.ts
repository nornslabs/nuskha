import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { GET as listRoute } from "@/app/api/conversations/route";
import { PUT as labelRoute } from "@/app/api/scan/[id]/person/route";
import { GET as shareRoute, POST as linkRoute } from "@/app/api/scan/[id]/share/route";
import { fakeServices, fakes } from "@/lib/fakes";
import { aMedicine, aMessage, aPrescription } from "../contract/records";

const OWNER = "00000000-0000-4000-8000-0000000000aa";
const STRANGER = "00000000-0000-4000-8000-0000000000bb";

const label = (id: string, body: unknown, userId = OWNER) =>
  labelRoute(
    new Request(`http://localhost/api/scan/${id}/person`, {
      method: "PUT",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.60", "x-test-user-id": userId },
      body: typeof body === "string" ? body : JSON.stringify({ account: userId, waitedMs: 0, ...(body as object) }),
    }),
    { params: Promise.resolve({ id }) },
  );

const share = (id: string, person: string) =>
  shareRoute(
    new Request(`http://localhost/api/scan/${id}/share`, {
      headers: { "x-real-ip": "203.0.113.60", "x-test-user-id": OWNER, "x-prescription-person": encodeURIComponent(JSON.stringify(person)) },
    }),
    { params: Promise.resolve({ id }) },
  );

const makeLink = (id: string, person: string | null) =>
  linkRoute(
    new Request(`http://localhost/api/scan/${id}/share`, {
      method: "POST",
      headers: { "x-real-ip": "203.0.113.60", "x-test-user-id": OWNER, "content-type": "application/json" },
      body: JSON.stringify({ person }),
    }),
    { params: Promise.resolve({ id }) },
  );

async function saved(person: string | null = null) {
  const prescription = aPrescription({ userId: OWNER, person, language: "en-IN", medicines: [aMedicine("Metformin")] });
  await fakeServices.database.savePrescription(prescription);
  await fakeServices.database.addMessage(prescription.id, aMessage());
  return (await fakeServices.database.findPrescription(prescription.id))!;
}

const stored = (id: string) => fakeServices.database.findPrescription(id);

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("FFMPEG_PATH", "/nonexistent-ffmpeg-binary");
  fakes.reset();
});

describe("who a prescription is for (R12.45)", () => {
  test.each(["Mom", "Dad", "Me", "Aunt Meera", "அம்மா", "क्\u200dष"])("saves %s, and changes nothing else", async (person) => {
    const before = await saved("Dad");

    const response = await label(before.id, { person });

    expect(response.status).toBe(200);
    expect(await stored(before.id)).toEqual({ ...before, person });
    expect(fakes.sarvamCalls()).toEqual([]);
  });

  test("is in the user's list on any device", async () => {
    const { id } = await saved();
    await label(id, { person: "  Mom " });

    const list = await listRoute(
      new Request("http://localhost/api/conversations", {
        headers: { "x-real-ip": "203.0.113.61", "x-test-user-id": OWNER },
      }),
    );

    expect((await list.json()).prescriptions).toMatchObject([{ id, person: "Mom" }]);
  });

  test.each([
    ["nothing", {}],
    ["an empty name", { person: "  " }],
    ["no name", { person: null }],
    ["another type", { person: 7 }],
    ["41 characters", { person: "a".repeat(41) }],
    ["a line break", { person: "Mom\nDad" }],
    ["a control character", { person: "Mom\u0000" }],
    ["no account", { person: "Mom", account: undefined }],
    ["no waiting time", { person: "Mom", waitedMs: undefined }],
    ["a waiting time below zero", { person: "Mom", waitedMs: -1 }],
    ["another field", { person: "Mom", status: "failed" }],
    ["malformed JSON", "{"],
  ])("refuses %s", async (_, body) => {
    const before = await saved("Dad");

    const response = await label(before.id, body);

    expect(response.status).toBe(400);
    expect(await stored(before.id)).toEqual(before);
  });

  test("another user gets the reply for a prescription that does not exist", async () => {
    const before = await saved("Dad");

    const [theirs, missing] = await Promise.all([
      label(before.id, { person: "Mom" }, STRANGER),
      label(randomUUID(), { person: "Mom" }, STRANGER),
    ]);

    expect(theirs.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await theirs.text()).toBe(await missing.text());
    expect(await stored(before.id)).toEqual(before);
  });

  test("a name that waited on one phone does not replace a newer one from another", async () => {
    const { id } = await saved();
    await label(id, { person: "Dad", waitedMs: 60_000 });

    const late = await label(id, { person: "Mom", waitedMs: 3_600_000 });

    // Done, as there is nothing left to send.
    expect(late.status).toBe(200);
    expect((await stored(id))?.person).toBe("Dad");
  });

  test("a name chosen by one account is refused while another is signed in", async () => {
    const before = await saved("Dad");

    expect((await label(before.id, { person: "Mom", account: STRANGER })).status).toBe(409);
    expect((await label(before.id, { person: "Mom", account: OWNER }, STRANGER)).status).toBe(409);

    expect(await stored(before.id)).toEqual(before);
  });

  test("a signed-out visitor is refused", async () => {
    const { id } = await saved("Dad");
    fakes.setUser(null);

    expect((await label(id, { person: "Mom" })).status).toBe(401);
    expect((await stored(id))?.person).toBe("Dad");
  });

  test("a failed save says so, and never logs the name", async () => {
    const logged = (["log", "info", "warn", "error"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    const { id } = await saved();
    const failing = vi.spyOn(fakeServices.database, "setPerson").mockRejectedValue(new Error("no room for Aunt Meera"));

    const response = await label(id, { person: "Aunt Meera" });
    failing.mockRestore();

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("Meera");
    const lines = logged.flatMap((spy) => spy.mock.calls.flat()).join(" ");
    logged.forEach((spy) => spy.mockRestore());
    expect(lines).toContain("person label");
    expect(lines).not.toContain("Meera");
  });
});

describe("family audio and the label", () => {
  test.each(["Dad", ""])("audio made for %j leaves the saved label as it was", async (person) => {
    const { id } = await saved("Mom");

    const response = await share(id, person);

    expect(response.status).toBe(200);
    expect((await response.json()).person).toBe(person || null);
    expect((await stored(id))?.person).toBe("Mom");
  });

  test("a name in any script reaches the audio", async () => {
    const { id } = await saved();

    expect((await (await share(id, "அம்மா")).json()).person).toBe("அம்மா");
  });

  test.each(["a".repeat(41), "Mom\nDad", "Mom\u0000"])("%j, which the label route would refuse, is refused", async (person) => {
    const { id } = await saved();

    expect((await share(id, person)).status).toBe(400);
    expect((await makeLink(id, person)).status).toBe(400);
  });

  test.each(["", null])("a link can be made for nobody, sent as %j", async (person) => {
    const { id } = await saved("Mom");

    expect((await makeLink(id, person)).status).toBe(200);
  });
});
