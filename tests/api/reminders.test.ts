import { createHmac, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { POST as webhookRoute } from "@/app/api/calls/webhook/route";
import { GET as reminderCronRoute } from "@/app/api/cron/reminders/route";
import { GET as getReminderRoute, PUT as putReminderRoute } from "@/app/api/scan/[id]/reminder/route";
import { runReminderCron } from "@/lib/calls/workflow";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import { aMedicine, aPrescription } from "../contract/records";

const USER_A = "11111111-1111-4111-8111-111111111111";

function signWebhook(body: string, secret: string) {
  return createHmac("sha256", secret).update(body).digest("hex");
}

async function seedReadyScan(userId = USER_A) {
  const rx = aPrescription({
    id: randomUUID(),
    userId,
    status: "ready",
    medicines: [aMedicine("Metformin")],
    summary: "Metformin 500 mg",
    explanationSummary: "Take Metformin after food.",
  });
  await fakeServices.database.savePrescription(rx);
  return rx;
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("CRON_SECRET", "test-cron-secret");
  vi.stubEnv("SARVAM_VOICE_AGENTS_API_KEY", "test-va-key");
  vi.stubEnv("SARVAM_ORG_ID", "test-org");
  vi.stubEnv("SARVAM_WORKSPACE_ID", "test-ws");
  vi.stubEnv("SARVAM_VOICE_AGENT_APP_ID", "test-patient-app");
  vi.stubEnv("SARVAM_FAMILY_VOICE_AGENT_APP_ID", "test-family-app");
  vi.stubEnv("SARVAM_TELEPHONY_CONNECTION_ID", "test-conn");
  vi.stubEnv("SARVAM_AGENT_PHONE_NUMBER", "+919999999999");
  vi.stubEnv("DEMO_PHONE", "+919876543210");
  vi.stubEnv("FAMILY_PHONE", "+919811111111");
  vi.stubEnv("SARVAM_WEBHOOK_SECRET", "whsec-test");
  fakes.reset();
});

describe("Scheduled reminder calls (#154, #168, #169)", () => {
  test("GET /api/cron/reminders returns 401 without valid CRON_SECRET", async () => {
    const unauth = await reminderCronRoute(new Request("http://localhost/api/cron/reminders"));
    expect(unauth.status).toBe(401);

    const wrong = await reminderCronRoute(
      new Request("http://localhost/api/cron/reminders", {
        headers: { authorization: "Bearer wrong-secret" },
      }),
    );
    expect(wrong.status).toBe(401);

    const ok = await reminderCronRoute(
      new Request("http://localhost/api/cron/reminders", {
        headers: { authorization: "Bearer test-cron-secret" },
      }),
    );
    expect(ok.status).toBe(200);
  });

  test("GET and PUT /api/scan/[id]/reminder create, read, edit, and disable a reminder", async () => {
    const rx = await seedReadyScan();

    fakes.setUser(null);
    expect(
      (
        await getReminderRoute(new Request(`http://localhost/api/scan/${rx.id}/reminder`), {
          params: Promise.resolve({ id: rx.id }),
        })
      ).status,
    ).toBe(401);

    fakes.setUser({ id: USER_A });
    const putRes = await putReminderRoute(
      new Request(`http://localhost/api/scan/${rx.id}/reminder`, {
        method: "PUT",
        headers: { "content-type": "application/json", "x-test-user-id": USER_A },
        body: JSON.stringify({ timeOfDay: "20:00", timezone: "Asia/Kolkata", enabled: true }),
      }),
      { params: Promise.resolve({ id: rx.id }), },
    );
    expect(putRes.status).toBe(200);
    const created = await putRes.json();
    expect(created.reminder).toMatchObject({
      scanId: rx.id,
      userId: USER_A,
      timeOfDay: "20:00",
      timezone: "Asia/Kolkata",
      enabled: true,
    });

    const getRes = await getReminderRoute(
      new Request(`http://localhost/api/scan/${rx.id}/reminder`, {
        headers: { "x-test-user-id": USER_A },
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).reminder.timeOfDay).toBe("20:00");

    // Auto-creates reminder from prescription schedule when none exists yet
    const rx2 = await seedReadyScan();
    const autoRes = await getReminderRoute(
      new Request(`http://localhost/api/scan/${rx2.id}/reminder`, {
        headers: { "x-test-user-id": USER_A },
      }),
      { params: Promise.resolve({ id: rx2.id }) },
    );
    expect(autoRes.status).toBe(200);
    const autoJson = await autoRes.json();
    expect(autoJson.reminder).toMatchObject({ scanId: rx2.id, enabled: true });
    expect(autoJson.reminder.timeOfDay).toMatch(/^\d{2}:\d{2}$/);

    // Disable reminder
    const disableRes = await putReminderRoute(
      new Request(`http://localhost/api/scan/${rx.id}/reminder`, {
        method: "PUT",
        headers: { "content-type": "application/json", "x-test-user-id": USER_A },
        body: JSON.stringify({ timeOfDay: "20:00", timezone: "Asia/Kolkata", enabled: false }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect((await disableRes.json()).reminder.enabled).toBe(false);
  });

  test("reminder 2 minutes ahead triggers call once per day, skips disabled, and escalates on no", async () => {
    const rx = await seedReadyScan();
    // 2026-12-26T14:28:00Z = 19:58 IST (2 minutes before 20:00 IST)
    const now = new Date("2026-12-26T14:28:00.000Z");

    await fakeServices.database.upsertReminder({
      userId: USER_A,
      scanId: rx.id,
      timeOfDay: "20:00",
      timezone: "Asia/Kolkata",
      enabled: true,
    });

    const first = await runReminderCron(now);
    expect(first).toEqual({ checked: 1, placed: 1, skipped: 0 });
    expect(state.callAttempts.size).toBe(1);

    // Same reminder does not call twice in one day
    const second = await runReminderCron(new Date("2026-12-26T14:31:00.000Z"));
    expect(second).toEqual({ checked: 1, placed: 0, skipped: 1 });
    expect(state.callAttempts.size).toBe(1);

    // Saying "no" on that reminder call escalates to family call once
    const patientAttempt = [...state.callAttempts.values()][0]!;
    const webhookBody = JSON.stringify({
      attempt_id: patientAttempt.attemptId,
      status: "connected",
      duration: 24,
      output_agent_variables: { took_medicine: "no", medicine: "Metformin" },
    });
    const webhookRes = await webhookRoute(
      new Request("http://localhost/api/calls/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-sarvam-signature": signWebhook(webhookBody, "whsec-test"),
        },
        body: webhookBody,
      }),
    );
    expect(webhookRes.status).toBe(200);
    expect((await webhookRes.json()).outcome).toBe("family_called");
    expect([...state.callAttempts.values()].filter((a) => a.kind === "family")).toHaveLength(1);

    // Turning reminder off stops future calls
    await fakeServices.database.upsertReminder({
      userId: USER_A,
      scanId: rx.id,
      timeOfDay: "20:00",
      timezone: "Asia/Kolkata",
      enabled: false,
    });
    const nextDay = await runReminderCron(new Date("2026-12-27T14:28:00.000Z"));
    expect(nextDay).toEqual({ checked: 0, placed: 0, skipped: 0 });
  });
});
