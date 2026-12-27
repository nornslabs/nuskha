import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DELETE as deleteAllRoute, GET as listRoute } from "@/app/api/conversations/route";
import { POST as uploadRoute } from "@/app/api/scan/route";
import { GET as openShareRoute } from "@/app/s/[token]/route";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import type { Prescription } from "@/lib/records";
import { aMedicine, aMessage, aPrescription, aShareLink } from "../contract/records";

const PATIENT = "patient";
const NEIGHBOUR = "neighbour";
const DAY_MS = 86_400_000;
const { database, storage } = fakeServices;

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.restoreAllMocks();
  fakes.reset();
});

afterEach(() => vi.useRealTimers());

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

/** A prescription with everything that can belong to one, as the app leaves it. */
async function aFullPrescription(userId: string, changes: Partial<Prescription> = {}) {
  const id = randomUUID();
  const folder = `prescriptions/${id}`;
  const conversation = await database.createConversation(undefined, userId);
  state.conversations.set(conversation.id, { ...conversation, createdAt: ago(DAY_MS) });
  await database.savePrescription(
    aPrescription({
      id,
      userId,
      conversationId: conversation.id,
      createdAt: ago(DAY_MS),
      status: "ready",
      photoPath: `${folder}/photo.jpg`,
      medicines: [{ ...aMedicine("Metformin"), clipPath: `${folder}/speech-1.wav` }],
      ...changes,
    }),
  );
  for (const name of ["photo.jpg", "pages/1.jpg", "speech-1.wav", "share-en-IN-Mom.m4a"]) {
    await storage.save(`${folder}/${name}`, new Uint8Array([1]), "application/octet-stream");
  }
  const link = { ...aShareLink(id), token: randomUUID(), audioPath: `${folder}/share-en-IN-Mom.m4a`, expiresAt: ago(-DAY_MS) };
  await database.saveShareLink(link);
  await database.addMessage(id, aMessage());
  await database.saveScanTurn({
    scanId: id, userId, questionText: "How many days?", answerText: "30 days.", answerAudioUrl: null, grounded: true,
  });
  await database.upsertReminder({ userId, scanId: id, timeOfDay: "08:00", enabled: true });
  return { id, token: link.token, conversationId: conversation.id };
}

/** The same paper each time. */
async function upload() {
  const jpeg = await sharp({ create: { width: 90, height: 60, channels: 3, background: "#eee" } }).jpeg().toBuffer();
  const form = new FormData();
  form.set("file", new File([new Uint8Array(jpeg)], "rx.jpg", { type: "image/jpeg" }));
  return uploadRoute(
    new Request("http://localhost/api/scan", {
      method: "POST",
      body: form,
      headers: { "x-real-ip": "203.0.113.70", "x-test-user-id": PATIENT },
    }),
  );
}

const request = (method: string, user: string, body?: unknown) =>
  new Request("http://localhost/api/conversations", {
    method,
    headers: { "x-real-ip": "203.0.113.70", "x-test-user-id": user, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const deleteAll = (user = PATIENT, body: unknown = { account: user, waitedMs: 0 }) =>
  deleteAllRoute(request("DELETE", user, body));
const listed = async (user: string) => (await listRoute(request("GET", user))).json();
const openShare = (token: string) =>
  openShareRoute(new Request(`http://localhost/s/${token}`), { params: Promise.resolve({ token }) });
const filesOf = (id: string) => storage.list(`prescriptions/${id}/`);

test("removes every prescription the user owns, in any status, with all that belongs to it", async () => {
  const statuses = ["uploaded", "checking", "rejected", "reading", "explaining", "ready", "failed"] as const;
  const all = await Promise.all(statuses.map((status) => aFullPrescription(PATIENT, { status })));
  expect((await openShare(all[5].token)).status).toBe(200);

  const response = await deleteAll();

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ deleted: true });
  expect(await listed(PATIENT)).toEqual({ conversations: [], prescriptions: [] });
  for (const { id, token } of all) {
    expect(await database.findPrescription(id)).toBeNull();
    expect(await filesOf(id)).toEqual([]);
    expect(await database.listScanTurns(id)).toEqual([]);
    expect(await database.getRemindersForScan(id, PATIENT)).toEqual([]);
    expect(await database.findShareLink(token)).toBeNull();
    expect((await openShare(token)).status).toBe(404);
  }
});

test("leaves another user's prescriptions, files, chats and links alone", async () => {
  await aFullPrescription(PATIENT);
  const other = await aFullPrescription(NEIGHBOUR);
  const before = await listed(NEIGHBOUR);

  await deleteAll();

  expect(await listed(NEIGHBOUR)).toEqual(before);
  expect(before.prescriptions).toHaveLength(1);
  expect(await filesOf(other.id)).toHaveLength(4);
  expect(await database.listScanTurns(other.id)).toHaveLength(1);
  expect((await openShare(other.token)).status).toBe(200);
});

test("refuses a request with no signed-in user, and deletes nothing", async () => {
  const { id } = await aFullPrescription(PATIENT);
  state.authUser.set("current", null);

  expect((await deleteAll()).status).toBe(401);

  expect(await database.findPrescription(id)).not.toBeNull();
});

test("a delete asked for by one account never runs while another is signed in", async () => {
  const mine = await aFullPrescription(PATIENT);
  const theirs = await aFullPrescription(NEIGHBOUR);

  expect((await deleteAll(NEIGHBOUR, { account: PATIENT, waitedMs: 0 })).status).toBe(409);

  expect(await database.findPrescription(mine.id)).not.toBeNull();
  expect(await database.findPrescription(theirs.id)).not.toBeNull();
});

test.each([undefined, {}, { waitedMs: 0 }, { account: PATIENT }, { account: PATIENT, waitedMs: -1 }])(
  "refuses %j, which does not say whose or since when",
  async (body) => {
    const { id } = await aFullPrescription(PATIENT);

    expect((await deleteAllRoute(request("DELETE", PATIENT, body))).status).toBe(400);

    expect(await database.findPrescription(id)).not.toBeNull();
  },
);

test("a delete that waited for a connection keeps what was added since it was asked for", async () => {
  const old = await aFullPrescription(PATIENT);
  const added = await aFullPrescription(PATIENT, { createdAt: ago(60_000) });

  expect((await deleteAll(PATIENT, { account: PATIENT, waitedMs: 3_600_000 })).status).toBe(200);

  expect(await database.findPrescription(old.id)).toBeNull();
  const { conversations, prescriptions } = await listed(PATIENT);
  expect(prescriptions.map(({ id }: { id: string }) => id)).toEqual([added.id]);
  expect(conversations.map(({ id }: { id: string }) => id)).toEqual([added.conversationId]);
});

test("a file that cannot be deleted is not reported as success, and asking again finishes", async () => {
  const [stuck, other] = [await aFullPrescription(PATIENT), await aFullPrescription(PATIENT)];
  vi.spyOn(console, "error").mockImplementation(() => {});
  const remove = storage.delete;
  const failing = vi.spyOn(storage, "delete").mockImplementation((path) =>
    path.includes(`${stuck.id}/pages`) ? Promise.reject(new Error("storage down")) : remove(path),
  );

  const first = await deleteAll();

  expect(first.status).toBe(503);
  expect(await first.json()).toEqual({ error: "not_finished" });
  expect(await database.findPrescription(other.id)).toBeNull();
  expect(await filesOf(stuck.id)).toEqual([`prescriptions/${stuck.id}/pages/1.jpg`]);
  // The link is closed all the same.
  expect((await openShare(stuck.token)).status).toBe(404);

  failing.mockRestore();
  expect((await deleteAll()).status).toBe(200);
  expect(await filesOf(stuck.id)).toEqual([]);
  expect(await listed(PATIENT)).toEqual({ conversations: [], prescriptions: [] });
});

test("a paper scanned again while its delete is unfinished is new, and outlives the retry", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const first = await (await upload()).json();
  vi.setSystemTime(Date.now() + 60_000);
  vi.spyOn(console, "error").mockImplementation(() => {});
  const failing = vi.spyOn(storage, "delete").mockRejectedValue(new Error("storage down"));
  expect((await deleteAll()).status).toBe(503);
  failing.mockRestore();

  vi.setSystemTime(Date.now() + 60_000);
  const again = await (await upload()).json();
  expect(again.duplicate).toBe(false);
  expect((await deleteAll(PATIENT, { account: PATIENT, waitedMs: 60_000 })).status).toBe(200);

  expect(await database.findPrescription(first.id)).toBeNull();
  expect(await database.findPrescription(again.id)).not.toBeNull();
});

test("a photo still being stored when everything is deleted does not stay", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(console, "error").mockImplementation(() => {});
  const save = storage.save;
  vi.spyOn(storage, "save").mockImplementationOnce(async (...file) => {
    await save(...file);
    vi.setSystemTime(Date.now() + 1_000);
    expect((await deleteAll()).status).toBe(200);
  });

  expect((await upload()).status).toBe(503);

  expect(state.prescriptions.size).toBe(0);
  expect(state.files.size).toBe(0);
  // What is sent after it stays.
  vi.setSystemTime(Date.now() + 1_000);
  expect((await upload()).status).toBe(201);
  expect(state.prescriptions.size).toBe(1);
});

test("what is still being deleted is not listed on any device", async () => {
  await aFullPrescription(PATIENT);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(storage, "delete").mockRejectedValue(new Error("storage down"));

  expect((await deleteAll()).status).toBe(503);

  expect((await listed(PATIENT)).prescriptions).toEqual([]);
});

test("storage that cannot list a folder is not taken to mean the folder is empty", async () => {
  const { id } = await aFullPrescription(PATIENT);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(storage, "list").mockRejectedValueOnce(new Error("storage down"));

  expect((await deleteAll()).status).toBe(503);
  expect((await deleteAll()).status).toBe(200);
  expect(await filesOf(id)).toEqual([]);
});
