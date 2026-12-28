import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postInboundCall } from "@/app/api/calls/inbound/route";
import { hashSecret } from "@/lib/access";
import { encryptPhone } from "@/lib/calls/crypto";
import { fakeServices, fakes } from "@/lib/fakes";
import { aMedicine, aPrescription } from "../contract/records";

describe("POST /api/calls/inbound (#117)", () => {
  const secret = "inbound-secret-1";
  const scanId = "scan-inbound-1";
  const webhookSecret = "sarvam-wh-secret-test";

  beforeEach(async () => {
    vi.stubEnv("NUSKHA_FAKES", "1");
    vi.stubEnv("SARVAM_WEBHOOK_SECRET", webhookSecret);
    fakes.reset();
    await fakeServices.database.savePrescription({
      ...aPrescription({ id: scanId, secretHash: hashSecret(secret), language: "en-IN", person: "Mom" }),
      medicines: [
        {
          ...aMedicine("Telma 40"),
          spokenSentence: "Take Telma 40 once at night after food.",
        },
      ],
      safetyLine: "This explains what your prescription says. Confirm doses with your pharmacist.",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  function signedRequest(payload: unknown, overrideSig?: string) {
    const raw = JSON.stringify(payload);
    const sig = overrideSig ?? createHmac("sha256", webhookSecret).update(raw).digest("hex");
    return new Request("http://localhost/api/calls/inbound", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-sarvam-signature": sig,
      },
      body: raw,
    });
  }

  it("refuses invalid webhook signatures without leaking patient data", async () => {
    const res = await postInboundCall(signedRequest({ scan_id: scanId }, "bad-signature"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "unauthorized" });
  });

  it("refuses non-consented prescriptions with 403", async () => {
    const res = await postInboundCall(signedRequest({ scan_id: scanId }));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({ error: "no_consent" });
  });

  it("returns medicines explanation and safety_line when consented and signature verified", async () => {
    await fakeServices.database.saveCallConsent({
      prescriptionId: scanId,
      patientPhoneEncrypted: encryptPhone("+919876543210"),
      patientConsented: false,
      familyPhoneEncrypted: encryptPhone("+919123456789"),
      familyConsented: true,
      dailyTimes: ["20:30"],
      timezoneOffsetMinutes: 330,
      updatedAt: new Date().toISOString(),
    });

    const res = await postInboundCall(
      signedRequest({ scan_id: scanId, caller_phone: "+919123456789", patient_name: "Mom" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.found).toBe(true);
    expect(body.agent_variables).toEqual({
      patient_name: "Mom",
      language: "English",
      medicines: "Take Telma 40 once at night after food.",
      safety_line: "This explains what your prescription says. Confirm doses with your pharmacist.",
      reminder_times: "none",
      last_reading: "none",
    });
  });

  it("refuses caller phones not matching consented numbers", async () => {
    await fakeServices.database.saveCallConsent({
      prescriptionId: scanId,
      patientPhoneEncrypted: encryptPhone("+919876543210"),
      patientConsented: true,
      familyPhoneEncrypted: null,
      familyConsented: false,
      dailyTimes: ["20:30"],
      timezoneOffsetMinutes: 330,
      updatedAt: new Date().toISOString(),
    });

    const res = await postInboundCall(signedRequest({ scan_id: scanId, caller_phone: "+919999999999" }));
    expect(res.status).toBe(401);
  });
});
