import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET as scheduleRoute } from "@/app/api/calls/schedule/route";
import { POST as webhookRoute } from "@/app/api/calls/webhook/route";
import { GET as getCallRoute, POST as placeCallRoute, PUT as putConsentRoute } from "@/app/api/scan/[id]/call/route";
import { hashSecret } from "@/lib/access";
import { runScheduledCalls } from "@/lib/calls/workflow";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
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
  test("enforces 8 AM - 9 PM window and places instant outbound call", async () => {
    const rx = await seedReadyPrescription();
    await putConsentRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "PUT",
        headers: callHeaders("203.0.113.55"),
        body: JSON.stringify({ patientPhone: "9876543210", patientConsented: true }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );

    // 22:00 IST (16:30 UTC) -> outside hours
    vi.setSystemTime(new Date("2026-12-28T16:30:00.000Z"));
    const lateRes = await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.56"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(lateRes.status).toBe(409);

    // Back to 10:30 IST -> succeeds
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

    // Transcript was never stored (R9.12)
    expect(JSON.stringify([...state.callAttempts.values()])).not.toContain("I stopped it");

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

    // Second patient call same day with "stopped" on same medicine -> daily limit skips family alert (R9.7)
    const call2 = await (await placeCallRoute(
      new Request(`http://localhost/api/scan/${rx.id}/call`, {
        method: "POST",
        headers: callHeaders("203.0.113.60"),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    )).json();
    const attempt2 = (await fakeServices.database.findCallAttempt(call2.attemptId))!;
    const dailySkipRes = await webhookRoute(
      new Request(`http://localhost/api/calls/webhook?secret=${encodeURIComponent(attempt2.webhookSecret)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attempt_id: call2.attemptId,
          status: "connected",
          final_agent_variables: { taken: "stopped", medicine: "Telmisartan" },
        }),
      }),
    );
    expect(await dailySkipRes.json()).toEqual({ outcome: "daily_limit_skipped" });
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
  });
});
