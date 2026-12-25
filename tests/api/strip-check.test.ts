import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postStripCheck } from "@/app/api/scan/[id]/strip-check/route";
import { hashSecret } from "@/lib/access";
import { fakeServices, fakes } from "@/lib/fakes";
import { aMedicine, aPrescription } from "../contract/records";

describe("POST /api/scan/[id]/strip-check (#110)", () => {
  const secret = "strip-secret-123";
  const scanId = "scan-strip-1";

  beforeEach(async () => {
    vi.stubEnv("NUSKHA_FAKES", "1");
    fakes.reset();
    await fakeServices.database.savePrescription({
      ...aPrescription({ id: scanId, secretHash: hashSecret(secret), language: "en-IN" }),
      medicines: [
        {
          ...aMedicine("Telma 40"),
          strength: { value: "40 mg", state: "ok" },
          frequency: { value: "0-0-1", state: "ok" },
          boxes: { value: [0, 0, 1], state: "ok" },
          foodTiming: { value: "After food", state: "ok" },
          days: { value: 30, state: "ok" },
          originalLine: { value: "Tab Telma 40 0-0-1", state: "ok" },
        },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  const sure = { medicines: [{ name: { confidence: 0.9 } }] };

  async function checkStrip(name: string, confidence: number) {
    vi.spyOn(fakeServices.sarvam, "jobResults").mockResolvedValue({
      result: { medicines: [{ name }] },
      annotations: { medicines: [{ name: { confidence } }] },
    } as unknown as Awaited<ReturnType<typeof fakeServices.sarvam.jobResults>>);
    const file = new File([new Uint8Array([1])], "strip.jpg", { type: "image/jpeg" });
    return (await postStripCheck(makeStripRequest(file), { params: Promise.resolve({ id: scanId }) })).json();
  }

  async function prescriptionNameIs(state: "check" | "missing") {
    await fakeServices.database.savePrescription({
      ...aPrescription({ id: scanId, secretHash: hashSecret(secret), language: "en-IN" }),
      medicines: [{ ...aMedicine("Telma 40"), name: { value: "Telma 40", state } }],
    });
  }

  it.each(["check", "missing"] as const)("never calls a name read as %s on the paper a match, or a mismatch", async (state) => {
    await prescriptionNameIs(state);

    for (const onStrip of ["Telma 40", "Metformin 500"]) {
      const body = await checkStrip(onStrip, 0.9);
      expect(body).toMatchObject({ status: "unclear", matchedMedicine: null });
    }
  });

  it.each([0.5, 0.2])("says nothing of a name read on the strip with a score of %s", async (confidence) => {
    const body = await checkStrip("Telma 40", confidence);

    expect(body).toMatchObject({ status: "unclear", detectedName: null, matchedMedicine: null });
    expect(body.message).not.toContain("Telma");
  });

  function makeStripRequest(file: File | null, headerSecret = secret) {
    const formData = new FormData();
    if (file) formData.append("photo", file);
    return new Request(`http://localhost/api/scan/${scanId}/strip-check`, {
      method: "POST",
      headers: {
        "x-real-ip": "203.0.113.71",
        ...(headerSecret ? { "x-prescription-secret": headerSecret } : {}),
      },
      body: formData,
    });
  }

  it("rejects unauthorized requests with 404", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "strip.jpg", { type: "image/jpeg" });
    const res = await postStripCheck(makeStripRequest(file, "wrong-secret"), { params: Promise.resolve({ id: scanId }) });
    expect(res.status).toBe(404);
  });

  it("rejects missing or invalid photos with 400", async () => {
    const res = await postStripCheck(makeStripRequest(null), { params: Promise.resolve({ id: scanId }) });
    expect(res.status).toBe(400);
  });

  it("matches a medicine on the prescription in memory without storing the photo", async () => {
    const saveSpy = vi.spyOn(fakeServices.storage, "save");
    vi.spyOn(fakeServices.sarvam, "jobResults").mockResolvedValue({
      result: { medicines: [{ name: "Telma 40 mg Tablet" }] },
      annotations: sure,
    } as unknown as Awaited<ReturnType<typeof fakeServices.sarvam.jobResults>>);

    const file = new File([new Uint8Array([1, 2, 3, 4])], "strip.jpg", { type: "image/jpeg" });
    const res = await postStripCheck(makeStripRequest(file), { params: Promise.resolve({ id: scanId }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("matched");
    expect(body.matchedMedicine).toBe("Telma 40");
    expect(body.audioBase64).toBeTruthy();
    expect(typeof body.turnId).toBe("string");
    expect(saveSpy).not.toHaveBeenCalled();

    const savedTurns = await fakeServices.database.listScanTurns(scanId);
    expect(savedTurns).toHaveLength(1);
    expect(savedTurns[0]).toMatchObject({
      id: body.turnId,
      scanId,
      questionText: "Check this medicine strip",
      answerText: body.message,
      grounded: true,
    });
  });

  it("reports not_on_prescription when a different medicine is read", async () => {
    vi.spyOn(fakeServices.sarvam, "jobResults").mockResolvedValue({
      result: { medicines: [{ name: "Metformin 500" }] },
      annotations: sure,
    } as unknown as Awaited<ReturnType<typeof fakeServices.sarvam.jobResults>>);

    const file = new File([new Uint8Array([1, 2, 3, 4])], "strip.jpg", { type: "image/jpeg" });
    const res = await postStripCheck(makeStripRequest(file), { params: Promise.resolve({ id: scanId }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("not_on_prescription");
    expect(body.detectedName).toBe("Metformin 500");
    expect(body.message).toContain("pharmacist");
  });

  it("returns unclear when no medicine name can be read from the strip", async () => {
    vi.spyOn(fakeServices.sarvam, "jobResults").mockResolvedValue({
      result: { medicines: [] },
    } as unknown as Awaited<ReturnType<typeof fakeServices.sarvam.jobResults>>);

    const file = new File([new Uint8Array([1, 2, 3, 4])], "strip.jpg", { type: "image/jpeg" });
    const res = await postStripCheck(makeStripRequest(file), { params: Promise.resolve({ id: scanId }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("unclear");
    expect(body.message).toContain("pharmacist");
  });
});
