import { beforeEach, describe, expect, test, vi } from "vitest";
import { hashSecret } from "@/lib/access";
import { encryptPhone } from "@/lib/calls/crypto";
import { placePatientCall, resolveInboundCall } from "@/lib/calls/workflow";
import { fakeServices, fakes } from "@/lib/fakes";
import * as voiceAgent from "@/lib/sarvam/voiceAgent";
import { aMedicine, aPrescription } from "../contract/records";

const SECRET = "patient-device-secret";

async function seedPrescription() {
  const rx = aPrescription({
    secretHash: hashSecret(SECRET),
    language: "en-IN",
    status: "ready",
    person: "Mom",
    medicines: [
      { ...aMedicine("Dolo"), spokenSentence: "Dolo: take one tablet after food." },
      { ...aMedicine("Telma"), spokenSentence: "Telma: take one tablet in the morning." },
    ],
  });
  await fakeServices.database.savePrescription(rx);
  await fakeServices.database.saveCallConsent({
    prescriptionId: rx.id,
    patientPhoneEncrypted: encryptPhone("+919876543210"),
    patientConsented: true,
    familyPhoneEncrypted: null,
    familyConsented: false,
    dailyTimes: ["09:00"],
    timezoneOffsetMinutes: 330,
    updatedAt: new Date().toISOString(),
  });
  return rx;
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("CALLING_ENABLED", "1");
  vi.stubEnv("SARVAM_VOICE_AGENTS_API_KEY", "test-key");
  vi.stubEnv("SARVAM_ORG_ID", "test-org");
  vi.stubEnv("SARVAM_WORKSPACE_ID", "test-ws");
  vi.stubEnv("SARVAM_VOICE_AGENT_APP_ID", "test-app");
  vi.stubEnv("SARVAM_TELEPHONY_CONNECTION_ID", "test-conn");
  vi.stubEnv("SARVAM_AGENT_PHONE_NUMBER", "+918000000000");
  fakes.reset();
});

describe("voice agent medicine info enrichment", () => {
  test("attaches uses and side effects for all medicines in parallel on outbound calls", async () => {
    const rx = await seedPrescription();
    await fakeServices.database.saveMedicineInfo({
      name: "dolo",
      labelId: null,
      uses: ["fever", "pain"],
      sideEffects: ["nausea"],
      fetchedAt: new Date().toISOString(),
    });
    await fakeServices.database.saveMedicineInfo({
      name: "telma",
      labelId: null,
      uses: ["high blood pressure"],
      sideEffects: ["dizziness"],
      fetchedAt: new Date().toISOString(),
    });

    const spy = vi.spyOn(voiceAgent, "placeOutboundCall");
    const outcome = await placePatientCall(rx.id, SECRET);
    expect(outcome).toMatchObject({ attemptId: expect.any(String) });

    expect(spy).toHaveBeenCalledTimes(1);
    const vars = spy.mock.calls[0][0].variables;
    expect(vars.medicines).toContain("Dolo: take one tablet after food.");
    expect(vars.medicines).toContain("fever, pain");
    expect(vars.medicines).toContain("nausea");
    expect(vars.medicines).toContain("high blood pressure");
    expect(vars.medicines).toContain("dizziness");
    expect(vars.medicine_info).toContain("fever, pain");
    expect(vars.medicine_info).toContain("high blood pressure");
    spy.mockRestore();
  });

  test("attaches uses and side effects on inbound call resolution", async () => {
    const rx = await seedPrescription();
    await fakeServices.database.saveMedicineInfo({
      name: "dolo",
      labelId: null,
      uses: ["fever"],
      sideEffects: ["nausea"],
      fetchedAt: new Date().toISOString(),
    });

    const outcome = await resolveInboundCall(
      { scanId: rx.id, prescriptionSecret: SECRET, callerPhone: "+919876543210", patientName: "Mom" },
      { signatureVerified: true },
    );
    expect(outcome.outcome).toBe("ok");
    if (outcome.outcome === "ok") {
      expect(outcome.agent_variables.medicines).toContain("Dolo: take one tablet after food.");
      expect(outcome.agent_variables.medicines).toContain("fever");
      expect(outcome.agent_variables.medicines).toContain("nausea");
    }
  });
});
