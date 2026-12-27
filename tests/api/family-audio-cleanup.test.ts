import { beforeEach, expect, test, vi } from "vitest";
import { DELETE as deleteRoute } from "@/app/api/scan/[id]/route";
import { hashSecret } from "@/lib/access";
import { explainPrescription } from "@/lib/explain/workflow";
import { speakPrescriptionClip } from "@/lib/explain/speech";
import { runRetentionCleanup } from "@/lib/retention/workflow";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import { createShareLink, prepareFamilyAudio, resolveShareLink } from "@/lib/share/workflow";
import { aMedicine, aPrescription } from "../contract/records";

const secret = "patient-device-secret";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("FFMPEG_PATH", "/nonexistent-ffmpeg-binary");
  vi.restoreAllMocks();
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
  await explainPrescription(prescription.id, secret, "en-IN");
  return prescription.id;
}

const familyFiles = () => [...state.files.keys()].filter((path) => path.includes("/share-"));

/** Family audio for two people, one of them no longer the current person. */
async function familyAudioForTwo(id: string) {
  await prepareFamilyAudio(id, secret, "Mom");
  await prepareFamilyAudio(id, secret, "Dad");
}

const deletePrescription = (id: string) =>
  deleteRoute(
    new Request(`http://localhost/api/scan/${id}`, {
      method: "DELETE",
      headers: { "x-real-ip": "203.0.113.60", "x-prescription-secret": secret },
    }),
    { params: Promise.resolve({ id }) },
  );

test("a language change removes everyone's family audio", async () => {
  const id = await explained();
  await familyAudioForTwo(id);

  await explainPrescription(id, secret, "hi-IN");

  expect(familyFiles()).toEqual([]);
});

test("delete removes family audio in every language and for every person", async () => {
  const id = await explained();
  await familyAudioForTwo(id);
  // Left by an earlier language, as when its removal did not get through.
  await fakeServices.storage.save(`prescriptions/${id}/share-ta-IN-default.m4a`, new Uint8Array([1]), "audio/mp4");

  expect((await deletePrescription(id)).status).toBe(200);

  expect([...state.files.keys()].filter((path) => path.startsWith(`prescriptions/${id}/`))).toEqual([]);
});

test("a file that cannot be removed is not reported as deleted, and is logged by id and error code only", async () => {
  const id = await explained();
  await prepareFamilyAudio(id, secret, "Mom");
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { token } = (await createShareLink(id, secret, "Mom"))!;
  const failing = vi.spyOn(fakeServices.storage, "delete").mockRejectedValue(
    Object.assign(new Error("Mom's Aspirin"), { code: "storage_down" }),
  );

  expect((await deletePrescription(id)).status).toBe(503);

  const lines = logged.mock.calls.map((call) => call.join(" "));
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) expect(line).toBe(`storage: delete failed id=${id} (storage_down)`);
  // Its link is closed all the same, and trying again finishes the job.
  expect(await resolveShareLink(token)).toEqual({ status: "missing" });
  failing.mockRestore();
  expect((await deletePrescription(id)).status).toBe(200);
  expect([...state.files.keys()].filter((path) => path.startsWith(`prescriptions/${id}/`))).toEqual([]);
  expect((await deletePrescription(id)).status).toBe(404);
});

test("a delete sent late by another account is refused, not taken for done", async () => {
  const id = await explained();
  const response = await deleteRoute(
    new Request(`http://localhost/api/scan/${id}`, {
      method: "DELETE",
      headers: { "x-real-ip": "203.0.113.60", "x-prescription-secret": secret, "content-type": "application/json" },
      body: JSON.stringify({ account: "someone-else" }),
    }),
    { params: Promise.resolve({ id }) },
  );

  expect(response.status).toBe(409);
  expect(await fakeServices.database.findPrescription(id)).not.toBeNull();
});

test("opening an expired link leaves the audio of a newer link to the same person", async () => {
  const id = await explained();
  const first = (await createShareLink(id, secret, "Mom"))!;
  const second = (await createShareLink(id, secret, "Mom"))!;
  const path = state.shareLinks.get(first.token)!.audioPath;
  await fakeServices.storage.save(path, new Uint8Array([1]), "audio/mp4");
  state.shareLinks.set(first.token, { ...state.shareLinks.get(first.token)!, expiresAt: "2020-01-01T00:00:00.000Z" });

  expect(await resolveShareLink(first.token)).toEqual({ status: "expired" });
  expect(state.files.has(path)).toBe(true);

  await fakeServices.database.deleteShareLink(second.token);
  await resolveShareLink(first.token);
  expect(state.files.has(path)).toBe(false);
});

test.each(["cleaned up", "opened"])("a link made while an expired one is %s keeps its audio", async (how) => {
  const id = await explained();
  // With an owner, or the cleanup would delete it whole.
  state.prescriptions.set(id, { ...state.prescriptions.get(id)!, userId: "patient" });
  const { audioPath } = (await prepareFamilyAudio(id, secret, "Mom"))!;
  await fakeServices.storage.save(audioPath, new Uint8Array([1, 2]), "audio/mp4");
  const old = (await createShareLink(id, secret, "Mom"))!;
  state.shareLinks.set(old.token, { ...state.shareLinks.get(old.token)!, expiresAt: "2020-01-01T00:00:00.000Z" });
  const isShared = fakeServices.database.isAudioShared;
  let made: Awaited<ReturnType<typeof createShareLink>> = null;
  vi.spyOn(fakeServices.database, "isAudioShared").mockImplementationOnce(async (...asked) => {
    const shared = await isShared(...asked);
    made = await createShareLink(id, secret, "Mom");
    return shared;
  });

  await (how === "opened" ? resolveShareLink(old.token) : runRetentionCleanup());

  const link = await resolveShareLink(made!.token);
  expect(link.status).toBe("active");
  expect(state.files.has(state.shareLinks.get(made!.token)!.audioPath)).toBe(true);
});

test.each(["speech", "family audio"])("%s made while its prescription is being deleted does not stay", async (kind) => {
  const id = await explained();
  const speak = fakeServices.sarvam.speak;
  let deleted: Promise<Response> | null = null;
  vi.spyOn(fakeServices.sarvam, "speak").mockImplementation(async (...asked) => {
    await (deleted ??= deletePrescription(id));
    return speak(...asked);
  });

  if (kind === "speech") await speakPrescriptionClip({ id, secret, clip: { kind: "summary" }, pace: 1 });
  else await prepareFamilyAudio(id, secret, "Mom");

  expect((await deleted!).status).toBe(200);
  expect([...state.files.keys()].filter((path) => path.startsWith(`prescriptions/${id}/`))).toEqual([]);
});

test("a new link to audio made earlier keeps that audio for its own 48 hours", async () => {
  const id = await explained();
  const path = (await prepareFamilyAudio(id, secret, "Mom"))!.audioPath;
  await fakeServices.storage.save(path, new Uint8Array([1, 2]), "audio/mp4");
  const save = vi.spyOn(fakeServices.storage, "save");

  const { token } = (await createShareLink(id, secret, "Mom"))!;

  expect(save).toHaveBeenCalledWith(state.shareLinks.get(token)!.audioPath, new Uint8Array([1, 2]), "audio/mp4", { ttlDays: 2 });
});
