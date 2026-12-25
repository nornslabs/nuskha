import { beforeEach, expect, test, vi } from "vitest";
import { DELETE as deleteRoute } from "@/app/api/scan/[id]/route";
import { hashSecret } from "@/lib/access";
import { explainPrescription } from "@/lib/explain/workflow";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import { prepareFamilyAudio } from "@/lib/share/workflow";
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

test("a file that cannot be removed is logged by id and error code only", async () => {
  const id = await explained();
  await prepareFamilyAudio(id, secret, "Mom");
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(fakeServices.storage, "delete").mockRejectedValue(
    Object.assign(new Error("Mom's Aspirin"), { code: "storage_down" }),
  );

  expect((await deletePrescription(id)).status).toBe(200);

  const lines = logged.mock.calls.map((call) => call.join(" "));
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) expect(line).toBe(`storage: delete failed id=${id} (storage_down)`);
});
