import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET as scheduleRoute } from "@/app/api/calls/schedule/route";
import { POST as webhookRoute } from "@/app/api/calls/webhook/route";
import { POST as placeCallRoute, PUT as putConsentRoute } from "@/app/api/scan/[id]/call/route";
import { GET as getCallRoute } from "@/app/api/scan/[id]/call/status/route";
import { hashSecret } from "@/lib/access";
import { placeFamilyCall, placePatientCall, runScheduledCalls, saveConsent } from "@/lib/calls/workflow";
import { fakeServices, fakes } from "@/lib/fakes";
import { placeOutboundCall, extractMissingAgentVariables } from "@/lib/sarvam/voiceAgent";
import { supabaseDatabase } from "@/lib/services/database";
import {
  createAppointment,
  createReading,
  createRefillRequest,
  createSideEffectReport,
  resetFakeToolStore,
  upsertMedicinePurchase,
} from "@/lib/tools/store";
import { aMedicine, aPrescription } from "../contract/records";

const SECRET = "patient-device-secret";

function callHeaders(ip = "203.0.113.50", secret = SECRET) {
  return {
    "x-real-ip": ip,
    "x-prescription-secret": secret,
    "content-type": "application/json",
  };
}

async function seedReadyPrescription() {
  const med = {
    ...aMedicine("Telmisartan"),
    spokenSentence: "Telmisartan 40 mg tablet: take one every morning.",
  };
  const rx = aPrescription({
    secretHash: hashSecret(SECRET),
    language: "en-IN",
    status: "ready",
    person: "Mom",
    medicines: [med],
  });
  await fakeServices.database.savePrescription(rx);
  return rx;
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  vi.stubEnv("CALLING_ENABLED", "1");
  vi.stubEnv("SARVAM_FAMILY_VOICE_AGENT_APP_ID", "family-app-id");
  vi.stubEnv("CRON_SECRET", "cron-secret");
  vi.useFakeTimers();
  // 10:30 IST (05:00 UTC), inside 8 AM - 9 PM window
  vi.setSystemTime(new Date("2026-12-28T05:00:00.000Z"));
  fakes.reset();
});

afterEach(() => vi.useRealTimers());

describe("Phase 9 calling consent, encryption, and kill switch (#81)", () => {
  test("encrypts phone numbers, masks responses, and deletes with prescription", async () => {
    const rx = await seedReadyPrescription();

    const putRes = await putConsentRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "PUT",
        headers: callHeaders("203.0.113.51"),
        body: JSON.stringify({
          patientPhone: "9876543210",
          patientConsented: true,
          familyPhone: "+919123456789",
          familyConsented: true,
          dailyTimes: ["10:30"],
        }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(putRes.status).toBe(200);
    const summary = await putRes.json();
    expect(summary.patientPhoneMasked).toBe("••••3210");
    expect(summary.familyPhoneMasked).toBe("••••6789");
    expect(summary.patientConsented).toBe(true);
    expect(summary.familyConsented).toBe(true);

    const stored = await fakeServices.database.findCallConsent(rx.id);
    expect(stored?.patientPhoneEncrypted).not.toContain("9876543210");
    expect(stored?.familyPhoneEncrypted).not.toContain("9123456789");

    const getRes = await getCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, { headers: callHeaders("203.0.113.52") }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toMatchObject({ patientPhoneMasked: "••••3210", familyPhoneMasked: "••••6789" });

    // Deleting prescription deletes encrypted numbers too (R9.12)
    await fakeServices.database.deletePrescription(rx.id);
    expect(await fakeServices.database.findCallConsent(rx.id)).toBeNull();
  });

  test("blocks outbound calls when operator kill switch is off (R9.13)", async () => {
    vi.stubEnv("CALLING_ENABLED", "0");
    const rx = await seedReadyPrescription();

    await putConsentRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "PUT",
        headers: callHeaders("203.0.113.53"),
        body: JSON.stringify({ patientPhone: "9876543210", patientConsented: true }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );

    const callRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.54"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(callRes.status).toBe(503);
    expect(await callRes.json()).toEqual({ error: "calling_disabled" });
  });
});

describe("Phase 9 Call me & webhook outcomes (#82, #83)", () => {
  test("places instant outbound call anytime (including late night)", async () => {
    const rx = await seedReadyPrescription();
    await putConsentRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "PUT",
        headers: callHeaders("203.0.113.55"),
        body: JSON.stringify({ patientPhone: "9876543210", patientConsented: true }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );

    // 22:00 IST (16:30 UTC) -> allowed anytime
    vi.setSystemTime(new Date("2026-12-28T16:30:00.000Z"));
    const lateRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.56"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(lateRes.status).toBe(200);

    // 10:30 IST -> succeeds
    vi.setSystemTime(new Date("2026-12-28T05:00:00.000Z"));
    const okRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.57"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(okRes.status).toBe(200);
    const { attemptId } = await okRes.json();
    expect(attemptId).toMatch(/^fake-attempt-/);

    const outbound = fakes.sarvamCalls().find((c) => c.request.kind === "voice_agent_outbound");
    expect(outbound?.request.languageName).toBe("English");
    expect((outbound?.request.agentVariables as Record<string, string>).medicines).toContain("Telmisartan 40 mg");
  });

  test("refuses forged webhooks, deduplicates attempt_id, alerts family on stopped once per day", async () => {
    const rx = await seedReadyPrescription();
    await putConsentRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "PUT",
        headers: callHeaders("203.0.113.58"),
        body: JSON.stringify({
          patientPhone: "9876543210",
          patientConsented: true,
          familyPhone: "+919123456789",
          familyConsented: true,
        }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );

    const callRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.59"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    const { attemptId } = await callRes.json();
    const attempt = (await fakeServices.database.findCallAttempt(attemptId))!;

    // Forged secret -> 401
    const forgedRes = await webhookRoute(
      new Request("http://localhost/api/calls/webhook?secret=wrong-secret", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ attempt_id: attemptId, status: "connected", final_agent_variables: { taken: "stopped" } }),
      }),
    );
    expect(forgedRes.status).toBe(401);

    // Real webhook with "stopped" -> places family call
    const stoppedPayload = {
      attempt_id: attemptId,
      status: "connected",
      final_agent_variables: { taken: "stopped", medicine: "Telmisartan" },
      interaction_transcript: [{ role: "user", text: "I stopped it" }],
    };
    const validRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(stoppedPayload),
      }),
    );
    expect(validRes.status).toBe(200);
    const validBody = await validRes.json();
    expect(validBody.outcome).toBe("family_called");
    expect(validBody.followUpAttemptId).toMatch(/^fake-attempt-/);

    // Webhook row updated with transcript and variables
    const updatedAttempt = await fakeServices.database.findCallAttempt(attemptId);
    expect(updatedAttempt?.transcript).toEqual(stoppedPayload.interaction_transcript);
    expect(updatedAttempt?.variables).toEqual(stoppedPayload.final_agent_variables);

    // Duplicate webhook -> ignored without placing a second call (R9.8)
    const dupRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(stoppedPayload),
      }),
    );
    expect(dupRes.status).toBe(200);
    expect(await dupRes.json()).toEqual({ outcome: "duplicate" });
    expect(fakes.sarvamCalls().filter((c) => c.request.kind === "voice_agent_outbound")).toHaveLength(2); // 1 patient + 1 family

    // No daily cap on family alerts: the 6th escalation is also placed
    for (let i = 2; i <= 5; i += 1) {
      const nextCall = await (await placeCallRoute(
        new Request(`http://localhost/api/scan/${rx.id}/call`, {
          method: "POST",
          headers: callHeaders(`203.0.113.${60 + i}`),
        }),
        { params: Promise.resolve({ id: rx.id }) },
      )).json();
      const nextAttempt = (await fakeServices.database.findCallAttempt(nextCall.attemptId))!;
      const nextRes = await webhookRoute(
        new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(nextAttempt.webhookSecret)}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            attempt_id: nextCall.attemptId,
            status: "connected",
            final_agent_variables: { taken: "stopped", medicine: "Telmisartan" },
          }),
        }),
      );
      expect((await nextRes.json()).outcome).toBe("family_called");
    }

    const call6 = await (await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.66"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    )).json();
    const attempt6 = (await fakeServices.database.findCallAttempt(call6.attemptId))!;
    const sixthCallRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt6.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attempt_id: call6.attemptId,
          status: "connected",
          final_agent_variables: { taken: "stopped", medicine: "Telmisartan" },
        }),
      }),
    );
    expect((await sixthCallRes.json()).outcome).toBe("family_called");
  });
});

describe("Phase 9 daily scheduled calls (#84)", () => {
  test("triggers scheduled calls only at matching local HH:MM and requires CRON_SECRET", async () => {
    const rx = await seedReadyPrescription();
    await putConsentRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "PUT",
        headers: callHeaders("203.0.113.61"),
        body: JSON.stringify({
          patientPhone: "9876543210",
          patientConsented: true,
          dailyTimes: ["10:30"],
        }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );

    const unauth = await scheduleRoute(new Request("http://localhost/api/calls/schedule"));
    expect(unauth.status).toBe(401);

    const res = await scheduleRoute(
      new Request("http://localhost/api/calls/schedule", {
        headers: { authorization: "Bearer cron-secret" },
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ triggered: 1 });

    // Different minute -> triggers 0
    const nonMatching = await runScheduledCalls(new Date("2026-12-28T05:01:00.000Z"));
    expect(nonMatching).toEqual({ triggered: 0 });

    // The same minute, once the paper's days are over -> triggers 0
    const afterDays = await runScheduledCalls(new Date("2027-06-28T05:00:00.000Z"));
    expect(afterDays).toEqual({ triggered: 0 });
  });
});

describe("Phase 9 live Voice Agent env, DEMO_PHONE/FAMILY_PHONE, and HMAC webhook", () => {
  test("placeOutboundCall returns { disabled: true } when voice env vars are missing", async () => {
    vi.stubEnv("NUSKHA_FAKES", "0");
    vi.stubEnv("SARVAM_VOICE_AGENTS_API_KEY", "");
    const res = await placeOutboundCall({
      to: "+919876543210",
      kind: "patient",
      scanId: "scan-1",
      variables: { patient_name: "Mom" },
    });
    expect(res).toEqual({ disabled: true });
  });

  test("uses DEMO_PHONE and FAMILY_PHONE, verifies HMAC signature, and never escalates on unknown", async () => {
    vi.stubEnv("DEMO_PHONE", "+919876543210");
    vi.stubEnv("FAMILY_PHONE", "+919123456789");
    vi.stubEnv("SARVAM_WEBHOOK_SECRET", "whsec-test-secret");
    const rx = await seedReadyPrescription();

    const callRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.70"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(callRes.status).toBe(200);
    const { attemptId } = await callRes.json();

    const outbound = fakes.sarvamCalls().find((c) => c.request.kind === "voice_agent_outbound");
    expect(outbound?.request.userPhoneNumber).toBe("+919876543210");
    expect(outbound?.request.agentVariables).toMatchObject({
      patient_name: "Mom",
      family_relation: "Mom",
      escalation_armed: "true",
    });

    // Invalid HMAC signature -> 401
    const rawUnknown = JSON.stringify({
      attempt_id: attemptId,
      status: "connected",
      duration: 42,
      output_agent_variables: { took_medicine: "unknown" },
    });
    const badSig = await webhookRoute(
      new Request("http://localhost/api/calls/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-sarvam-signature": "bad-sig" },
        body: rawUnknown,
      }),
    );
    expect(badSig.status).toBe(401);

    // Valid HMAC with unknown -> retries patient, NEVER escalates to family
    const sigUnknown = createHmac("sha256", "whsec-test-secret").update(rawUnknown).digest("hex");
    const unknownRes = await webhookRoute(
      new Request("http://localhost/api/calls/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-sarvam-signature": sigUnknown },
        body: rawUnknown,
      }),
    );
    expect(unknownRes.status).toBe(200);
    expect((await unknownRes.json()).outcome).toBe("retry_scheduled");
    expect(fakes.sarvamCalls().filter((c) => c.request.callKind === "family")).toHaveLength(0);

    // no_not_yet -> escalates to FAMILY_PHONE
    const call2 = await (await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.71"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    )).json();
    const rawNotYet = JSON.stringify({
      attempt_id: call2.attemptId,
      status: "connected",
      duration: 55,
      output_agent_variables: {
        took_medicine: "no_not_yet",
        missed_medicines: "Telmisartan",
        family_name: "Sagar",
        family_relation: "Mom",
      },
    });
    const sigNotYet = createHmac("sha256", "whsec-test-secret").update(rawNotYet).digest("hex");
    const notYetRes = await webhookRoute(
      new Request("http://localhost/api/calls/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-sarvam-signature": sigNotYet },
        body: rawNotYet,
      }),
    );
    expect(notYetRes.status).toBe(200);
    expect((await notYetRes.json()).outcome).toBe("family_called");
    const familyCalls = fakes.sarvamCalls().filter((c) => c.request.callKind === "family");
    expect(familyCalls).toHaveLength(1);
    expect(familyCalls[0].request.userPhoneNumber).toBe("+919123456789");
  });

  test("places separate family call with distinct script and number, and escalates on 'no'", async () => {
    vi.stubEnv("SARVAM_VOICE_AGENT_APP_ID", "patient-app-id");
    vi.stubEnv("SARVAM_FAMILY_VOICE_AGENT_APP_ID", "family-app-id");
    vi.stubEnv("DEMO_PHONE", "+919876543210");
    vi.stubEnv("FAMILY_PHONE", "+919123456789");
    const rx = await seedReadyPrescription();

    // Separate patient call button -> patient script + patient number
    const patientRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.72"),
        body: JSON.stringify({ kind: "patient" }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(patientRes.status).toBe(200);
    const { attemptId: patientAttemptId } = await patientRes.json();

    // Separate family call button -> family script + family number
    const familyRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.73"),
        body: JSON.stringify({ kind: "family" }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(familyRes.status).toBe(200);

    const calls = fakes.sarvamCalls().filter((c) => c.request.kind === "voice_agent_outbound");
    expect(calls[0].request).toMatchObject({
      callKind: "patient",
      appId: "patient-app-id",
      userPhoneNumber: "+919876543210",
    });
    expect(calls[1].request).toMatchObject({
      callKind: "family",
      appId: "family-app-id",
      userPhoneNumber: "+919123456789",
    });

    // Patient call ends with "no" on a fresh scan -> server places second call to family with required variables
    const rx2 = await seedReadyPrescription();
    const patient2Res = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx2.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.75"),
        body: JSON.stringify({ kind: "patient" }),
      }),
      { params: Promise.resolve({ id: rx2.id }) },
    );
    const { attemptId: patient2AttemptId } = await patient2Res.json();
    const attempt = (await fakeServices.database.findCallAttempt(patient2AttemptId))!;
    const noRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attempt_id: patient2AttemptId,
          status: "connected",
          output_agent_variables: { took_medicine: "no", missed_medicines: "Telmisartan" },
        }),
      }),
    );
    expect(noRes.status).toBe(200);
    expect((await noRes.json()).outcome).toBe("family_called");

    const allFamilyCalls = fakes.sarvamCalls().filter((c) => c.request.callKind === "family");
    expect(allFamilyCalls).toHaveLength(2);
    expect(allFamilyCalls[1].request).toMatchObject({
      appId: "family-app-id",
      userPhoneNumber: "+919123456789",
    });
    expect(allFamilyCalls[1].request.agentVariables).toMatchObject({
      escalation_reason: "no_not_yet",
      missed_medicines: "Telmisartan",
      family_relation: "Mom",
    });
    expect(allFamilyCalls[1].request.agentVariables).toHaveProperty("audio_link");

    // Redelivered webhook with same attempt_id -> idempotent duplicate, no second family call
    const dupNoRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attempt_id: patient2AttemptId,
          status: "connected",
          output_agent_variables: { took_medicine: "no", missed_medicines: "Telmisartan" },
        }),
      }),
    );
    expect(dupNoRes.status).toBe(200);
    expect(await dupNoRes.json()).toEqual({ outcome: "duplicate" });
    expect(fakes.sarvamCalls().filter((c) => c.request.callKind === "family")).toHaveLength(2);

    // No daily cap on family calls: the 6th patient escalation is also placed
    for (let i = 2; i <= 5; i += 1) {
      const nextCall = await (await placeCallRoute(
        new Request(`http://localhost/api/scan/${rx2.id}/call`, {
          method: "POST",
          headers: callHeaders(`203.0.113.${74 + i}`),
        }),
        { params: Promise.resolve({ id: rx2.id }) },
      )).json();
      const nextAttempt = (await fakeServices.database.findCallAttempt(nextCall.attemptId))!;
      const nextRes = await webhookRoute(
        new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(nextAttempt.webhookSecret)}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            attempt_id: nextCall.attemptId,
            status: "connected",
            output_agent_variables: { took_medicine: "yes", mentions_side_effect: true },
          }),
        }),
      );
      expect(nextRes.status).toBe(200);
      expect((await nextRes.json()).outcome).toBe("family_called");
    }

    const call6 = await (await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx2.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.80"),
      }),
      { params: Promise.resolve({ id: rx2.id }) },
    )).json();
    const attempt6 = (await fakeServices.database.findCallAttempt(call6.attemptId))!;
    const sixthRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt6.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attempt_id: call6.attemptId,
          status: "connected",
          output_agent_variables: { took_medicine: "yes", mentions_side_effect: true },
        }),
      }),
    );
    expect(sixthRes.status).toBe(200);
    expect((await sixthRes.json()).outcome).toBe("family_called");
    expect(fakes.sarvamCalls().filter((c) => c.request.callKind === "family")).toHaveLength(7);
  });

  test("returns { disabled: true } for family call when SARVAM_FAMILY_VOICE_AGENT_APP_ID is unset", async () => {
    vi.stubEnv("SARVAM_VOICE_AGENT_APP_ID", "patient-app-id");
    vi.stubEnv("SARVAM_FAMILY_VOICE_AGENT_APP_ID", "");
    const res = await placeOutboundCall({
      to: "+919123456789",
      kind: "family",
      scanId: "scan-1",
      variables: { escalation_reason: "no_not_yet" },
    });
    expect(res).toEqual({ disabled: true });
    expect(fakes.sarvamCalls().filter((c) => c.request.callKind === "family")).toHaveLength(0);
  });

  test("always passes webhook_config.url on family outbound calls", async () => {
    const rx = await seedReadyPrescription();
    vi.stubEnv("NUSKHA_FAKES", "0");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    vi.stubEnv("SARVAM_VOICE_AGENTS_API_KEY", "va-key");
    vi.stubEnv("SARVAM_ORG_ID", "org-1");
    vi.stubEnv("SARVAM_WORKSPACE_ID", "ws-1");
    vi.stubEnv("SARVAM_VOICE_AGENT_APP_ID", "patient-app-id");
    vi.stubEnv("SARVAM_VOICE_AGENT_APP_VERSION", "1");
    vi.stubEnv("SARVAM_FAMILY_VOICE_AGENT_APP_ID", "family-app-id");
    vi.stubEnv("SARVAM_FAMILY_VOICE_AGENT_APP_VERSION", "1");
    vi.stubEnv("SARVAM_TELEPHONY_CONNECTION_ID", "conn-1");
    vi.stubEnv("SARVAM_AGENT_PHONE_NUMBER", "+918000000000");

    const findRxSpy = vi.spyOn(supabaseDatabase, "findPrescription").mockResolvedValueOnce({ ...rx, messages: [] });
    const saveAttemptSpy = vi.spyOn(supabaseDatabase, "saveCallAttempt").mockResolvedValueOnce();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ attempt_id: "live-family-1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    try {
      const res = await placeOutboundCall({
        to: "+919123456789",
        kind: "family",
        scanId: rx.id,
        variables: { escalation_reason: "no" },
      });
      expect(res).toEqual({ disabled: false, attemptId: "live-family-1" });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
      expect(body.webhook_config).toMatchObject({
        url: expect.stringMatching(/^http:\/\/localhost:3000\/api\/calls\/webhook\?secret=/),
        metadata: { scan_id: rx.id, kind: "family" },
      });
    } finally {
      fetchSpy.mockRestore();
      findRxSpy.mockRestore();
      saveAttemptSpy.mockRestore();
    }
  });

  test("family webhook records status, duration, transcript, family_acknowledged and never re-escalates", async () => {
    const rx = await seedReadyPrescription();
    await putConsentRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "PUT",
        headers: callHeaders("203.0.113.80"),
        body: JSON.stringify({
          patientPhone: "+919876543210",
          patientConsented: true,
          familyPhone: "+919123456789",
          familyConsented: true,
        }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );

    const familyCallRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.80"),
        body: JSON.stringify({ kind: "family" }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(familyCallRes.status).toBe(200);
    const { attemptId } = (await familyCallRes.json()) as { attemptId: string };
    const attempt = (await fakeServices.database.findCallAttempt(attemptId))!;

    const webhookRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attempt_id: attemptId,
          status: "connected",
          duration: 24,
          interaction_transcript: [{ role: "user", text: "Okay I will call her." }],
          output_agent_variables: { family_acknowledged: true },
        }),
      }),
    );
    expect(webhookRes.status).toBe(200);
    expect(await webhookRes.json()).toEqual({ outcome: "recorded" });

    const updated = (await fakeServices.database.findCallAttempt(attemptId))!;
    expect(updated.status).toBe("connected");
    expect(updated.duration).toBe(24);
    expect(updated.transcript).toEqual([{ role: "user", text: "Okay I will call her." }]);
    expect(updated.familyAcknowledged).toBe(true);
    expect(updated.needsWhatsapp).toBe(false);
    expect(fakes.sarvamCalls().filter((c) => c.request.callKind === "family")).toHaveLength(1);
  });

  test("family webhook sets needs_whatsapp=true and logs fallback on no_answer, busy, and failed without re-escalating", async () => {
    const rx = { ...(await seedReadyPrescription()), userId: "user-1" };
    await fakeServices.database.savePrescription(rx);
    await saveConsent(
      rx.id,
      null,
      {
        patientPhone: "+919876543210",
        patientConsented: true,
        familyPhone: "+919123456789",
        familyConsented: true,
      },
      "user-1",
    );

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      for (const status of ["no_answer", "busy", "failed"] as const) {
        const placed = await placeFamilyCall(rx.id, null, { userId: "user-1" });
        expect(placed).toMatchObject({ attemptId: expect.any(String) });
        const attemptId = (placed as { attemptId: string }).attemptId;
        const attempt = (await fakeServices.database.findCallAttempt(attemptId))!;

        const res = await webhookRoute(
          new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt.webhookSecret)}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              attempt_id: attemptId,
              status,
              duration: 0,
            }),
          }),
        );
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.outcome).toBe(status === "failed" ? "failed" : "recorded");
        expect(body.shareUrl).toMatch(/^\/s\//);

        const updated = (await fakeServices.database.findCallAttempt(attemptId))!;
        expect(updated.status).toBe(status);
        expect(updated.familyAcknowledged).toBe(false);
        expect(updated.needsWhatsapp).toBe(true);
      }

      expect(warnSpy).toHaveBeenCalledTimes(3);
      expect(warnSpy.mock.calls[0]?.[0]).toContain("needs_whatsapp=true");
      expect(fakes.sarvamCalls().filter((c) => c.request.callKind === "family")).toHaveLength(3);
    } finally {
      warnSpy.mockRestore();
    }
  });

  test("family call includes full patient context across refills, side effects, appointments, purchases, readings, calls, questions, and memory", async () => {
    resetFakeToolStore();
    const rx = { ...(await seedReadyPrescription()), userId: "user-1" };
    await fakeServices.database.savePrescription(rx);
    await saveConsent(
      rx.id,
      null,
      {
        patientPhone: "+919876543210",
        patientConsented: true,
        familyPhone: "+919123456789",
        familyConsented: true,
      },
      "user-1",
    );

    await createRefillRequest({
      userId: "user-1",
      scanId: rx.id,
      medicine: "Telmisartan",
      quantity: "1 strip",
    });
    await createSideEffectReport({
      userId: "user-1",
      scanId: rx.id,
      medicine: "Telmisartan",
      symptom: "dizziness",
    });
    await createAppointment({
      userId: "user-1",
      scanId: rx.id,
      type: "lab",
      item: "CBC",
      appointmentDate: "2026-12-30",
      slot: "08:00",
      bookedBy: "patient_call",
    });
    await upsertMedicinePurchase({
      userId: "user-1",
      prescriptionId: rx.id,
      medicineKey: "telmisartan",
      medicineName: "Telmisartan",
      requiredQty: 30,
      quantity: 10,
      mode: "set",
      unit: "tablets",
    });
    await createReading({
      userId: "user-1",
      kind: "bp",
      value: "130/80",
    });
    await fakeServices.database.saveScanTurn({
      scanId: rx.id,
      userId: "user-1",
      questionText: "When should I take Telmisartan?",
      answerText: "Your prescription says once every morning.",
      grounded: true,
      answerAudioUrl: null,
    });
    await fakeServices.database.saveMemoryFact({
      userId: "user-1",
      person: "Mom",
      kind: "preference",
      fact: "Prefers calls after breakfast",
    });

    // 1. Direct/manual family call (and side_effect escalation reason)
    const manual = await placeFamilyCall(rx.id, null, {
      userId: "user-1",
      escalationReason: "side_effect",
    });
    expect(manual).toMatchObject({ attemptId: expect.any(String) });
    const manualVars = fakes
      .sarvamCalls()
      .filter((c) => c.request.callKind === "family")[0]
      ?.request.agentVariables as Record<string, string>;

    expect(manualVars.medicines).toContain("Telmisartan 40 mg tablet");
    expect(manualVars.refill_requests).toBe("refill for Telmisartan (1 strip, requested)");
    expect(manualVars.side_effects).toBe("side effect for Telmisartan: dizziness");
    expect(manualVars.appointments).toBe("lab appointment for CBC on 2026-12-30 at 08:00 (booked)");
    expect(manualVars.purchases).toBe("Telmisartan: bought 10 of 30 tablets");
    expect(manualVars.readings).toBe("bp 130/80");
    expect(manualVars.last_reading).toBe("bp 130/80");
    expect(manualVars.recent_questions).toContain("When should I take Telmisartan?");
    expect(manualVars.memory_notes).toContain("Prefers calls after breakfast");
    expect(manualVars.patient_requests).toContain("refill for Telmisartan (1 strip, requested)");
    expect(manualVars.patient_refill_request).toContain("refill for Telmisartan (1 strip, requested)");
    expect(manualVars.patient_refill_request).toContain("side effect for Telmisartan: dizziness");
    expect(manualVars.patient_refill_request).toContain("lab appointment for CBC on 2026-12-30 at 08:00 (booked)");
    expect(manualVars.patient_refill_request).toContain("Telmisartan: bought 10 of 30 tablets");
    expect(manualVars.patient_refill_request).toContain("When should I take Telmisartan?");
    expect(manualVars.patient_refill_request).toContain("Prefers calls after breakfast");
    expect(manualVars.full_context).toContain("Refills: refill for Telmisartan (1 strip, requested)");
    expect(manualVars.full_context).toContain("Purchases: Telmisartan: bought 10 of 30 tablets");
    expect(manualVars.full_context).toContain("Recent questions: Q: When should I take Telmisartan?");
    expect(manualVars.full_context).toContain("Notes: Prefers calls after breakfast");
    expect(manualVars.report).toContain("reported a side effect with Telmisartan");
    expect(manualVars.report).toContain("Patient context:");
    expect(manualVars.report).toContain("refill for Telmisartan (1 strip, requested)");

    // 2. Escalated family call from patient call webhook
    const patientCall = await placePatientCall(rx.id, null, { userId: "user-1" });
    expect(patientCall).toMatchObject({ attemptId: expect.any(String) });
    const { attemptId } = patientCall as { attemptId: string };
    const attempt = (await fakeServices.database.findCallAttempt(attemptId))!;

    const webhookRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attempt_id: attemptId,
          status: "connected",
          output_agent_variables: { took_medicine: "no_not_yet", missed_medicines: "Telmisartan" },
        }),
      }),
    );
    expect(webhookRes.status).toBe(200);
    expect((await webhookRes.json()).outcome).toBe("family_called");

    const escalatedVars = fakes
      .sarvamCalls()
      .filter((c) => c.request.callKind === "family")[1]
      ?.request.agentVariables as Record<string, string>;

    expect(escalatedVars.refill_requests).toBe("refill for Telmisartan (1 strip, requested)");
    expect(escalatedVars.side_effects).toBe("side effect for Telmisartan: dizziness");
    expect(escalatedVars.appointments).toBe("lab appointment for CBC on 2026-12-30 at 08:00 (booked)");
    expect(escalatedVars.purchases).toBe("Telmisartan: bought 10 of 30 tablets");
    expect(escalatedVars.last_reading).toBe("bp 130/80");
    expect(escalatedVars.recent_calls).toContain("patient call (connected)");
    expect(escalatedVars.patient_refill_request).toContain("refill for Telmisartan (1 strip, requested)");
    expect(escalatedVars.patient_refill_request).toContain("patient call (connected)");
    expect(escalatedVars.full_context).toContain("Recent calls:");
    expect(escalatedVars.report).toContain("Patient context:");
    expect(escalatedVars.report).toContain("refill for Telmisartan (1 strip, requested)");
  });

  test("extractMissingAgentVariables parses Sarvam 422 unknown variable list", () => {
    const detail = JSON.stringify({
      error: {
        message: "(422) Invalid Parameter",
        type: "invalid_parameter",
        code: 422,
        data: {
          details:
            "Agent variables '{'readings', 'patient_requests', 'full_context', 'refill_requests'}' not found in agent variables of app 'family-agen-507e3e14-211c'",
        },
      },
    });
    expect(extractMissingAgentVariables(detail)).toEqual([
      "readings",
      "patient_requests",
      "full_context",
      "refill_requests",
    ]);
    expect(extractMissingAgentVariables("some other error")).toEqual([]);
  });

  test("webhook returns 200 with outcome=failed instead of 500 when family escalation fails", async () => {
    vi.stubEnv("SARVAM_FAMILY_VOICE_AGENT_APP_ID", "family-app-id");
    const rx = { ...(await seedReadyPrescription()), userId: "user-1" };
    await fakeServices.database.savePrescription(rx);
    await saveConsent(
      rx.id,
      null,
      {
        patientPhone: "+919876543210",
        patientConsented: true,
        familyPhone: "+919123456789",
        familyConsented: true,
      },
      "user-1",
    );
    const patientCall = await placePatientCall(rx.id, null, { userId: "user-1" });
    const { attemptId } = patientCall as { attemptId: string };
    const attempt = (await fakeServices.database.findCallAttempt(attemptId))!;

    fakes.fail("sarvam", Object.assign(new Error("sarvam outbound failed (422)"), { status: 422 }));

    const webhookRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attempt_id: attemptId,
          status: "connected",
          output_agent_variables: { took_medicine: "no_not_yet", missed_medicines: "Telmisartan" },
        }),
      }),
    );
    expect(webhookRes.status).toBe(200);
    expect((await webhookRes.json()).outcome).toBe("failed");
  });
});
