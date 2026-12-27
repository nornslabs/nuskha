import { createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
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

async function seedReadyScan(userId = USER_A, createdAt = "2026-12-26T00:00:00.000Z", days: number | null = 7) {
  const med = {
    ...aMedicine("Metformin"),
    boxes: { value: [1, 0, 1] as [number, number, number], state: "ok" as const },
    days: { value: days, state: days === null ? ("missing" as const) : ("ok" as const) },
  };
  const rx = aPrescription({
    id: randomUUID(),
    userId,
    createdAt,
    status: "ready",
    medicines: [med],
    summary: "Metformin 500 mg",
    explanationSummary: "Take Metformin morning and night for 7 days.",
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

afterEach(() => vi.useRealTimers());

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

  test("GET /api/scan/[id]/reminder auto-creates all dose reminders + days and PUT toggles them", async () => {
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
    const getRes = await getReminderRoute(
      new Request(`http://localhost/api/scan/${rx.id}/reminder`, {
        headers: { "x-test-user-id": USER_A },
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(getRes.status).toBe(200);
    const { reminders } = await getRes.json();
    expect(reminders).toHaveLength(2);
    expect(reminders.map((r: { timeOfDay: string }) => r.timeOfDay)).toEqual(["08:30", "20:30"]);
    expect(reminders[0]).toMatchObject({ scanId: rx.id, userId: USER_A, days: 7, enabled: true });

    // Disable all reminders for scan
    const disableRes = await putReminderRoute(
      new Request(`http://localhost/api/scan/${rx.id}/reminder`, {
        method: "PUT",
        headers: { "content-type": "application/json", "x-test-user-id": USER_A },
        body: JSON.stringify({ enabled: false }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(disableRes.status).toBe(200);
    const disabled = (await disableRes.json()).reminders;
    expect(disabled).toHaveLength(2);
    expect(disabled.every((r: { enabled: boolean }) => !r.enabled)).toBe(true);
  });

  test("fires each daily dose time once, escalates on no, and stops after prescription days", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T02:58:00.000Z"));
    const rx = await seedReadyScan(USER_A, "2026-12-26T00:00:00.000Z");

    await getReminderRoute(
      new Request(`http://localhost/api/scan/${rx.id}/reminder`, {
        headers: { "x-test-user-id": USER_A },
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );

    // 08:28 IST = 02:58 UTC (2 minutes before 08:30 IST) -> triggers morning reminder
    const morning = await runReminderCron(new Date("2026-12-26T02:58:00.000Z"));
    expect(morning).toEqual({ checked: 2, placed: 1, skipped: 1 });
    expect(state.callAttempts.size).toBe(1);

    // Re-running 2 minutes later does not double-call the morning slot
    vi.setSystemTime(new Date("2026-12-26T03:00:00.000Z"));
    const morningRepeat = await runReminderCron(new Date("2026-12-26T03:00:00.000Z"));
    expect(morningRepeat).toEqual({ checked: 2, placed: 0, skipped: 2 });

    // 20:28 IST = 14:58 UTC (2 minutes before 20:30 IST) -> triggers night reminder too
    vi.setSystemTime(new Date("2026-12-26T14:58:00.000Z"));
    const night = await runReminderCron(new Date("2026-12-26T14:58:00.000Z"));
    expect(night).toEqual({ checked: 2, placed: 1, skipped: 1 });
    expect(state.callAttempts.size).toBe(2);

    // Saying "no" on that reminder call escalates to family call once
    const nightAttempt = [...state.callAttempts.values()][1]!;
    const webhookBody = JSON.stringify({
      attempt_id: nightAttempt.attemptId,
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

    // Past 7 days (2027-01-03) -> reminders stop automatically
    const afterDays = await runReminderCron(new Date("2027-01-03T02:58:00.000Z"));
    expect(afterDays).toEqual({ checked: 2, placed: 0, skipped: 2 });
  });

  // 08:28 IST, two minutes before the 08:30 reminder.
  const MORNING = "T02:58:00.000Z";

  test.each([
    { paper: "gives no number of days", days: null, last: "2026-12-26", after: "2026-12-27" },
    { paper: "gives 7 days", days: 7, last: "2027-01-01", after: "2027-01-02" },
  ])("a reminder saved without an end date stops when the paper $paper", async ({ days, last, after }) => {
    const rx = await seedReadyScan(USER_A, "2026-12-26T00:00:00.000Z", days);
    await fakeServices.database.upsertReminder({ userId: USER_A, scanId: rx.id, timeOfDay: "08:30", enabled: true });
    vi.useFakeTimers();

    vi.setSystemTime(new Date(`${last}${MORNING}`));
    expect(await runReminderCron(new Date())).toMatchObject({ placed: 1 });

    vi.setSystemTime(new Date(`${after}${MORNING}`));
    expect(await runReminderCron(new Date())).toMatchObject({ placed: 0, skipped: 1 });
  });

  test("new and changed reminders are saved with their end date", async () => {
    const rx = await seedReadyScan(USER_A, "2026-12-26T00:00:00.000Z", null);
    const params = { params: Promise.resolve({ id: rx.id }) };
    const url = `http://localhost/api/scan/${rx.id}/reminder`;
    const headers = { "content-type": "application/json", "x-test-user-id": USER_A };

    const created = await (await getReminderRoute(new Request(url, { headers }), params)).json();
    const body = JSON.stringify({ enabled: true, timeOfDay: "21:15" });
    const changed = await (await putReminderRoute(new Request(url, { method: "PUT", headers, body }), params)).json();

    expect(created.reminders).toHaveLength(2);
    expect(changed.reminders).toHaveLength(3);
    for (const { endsAt } of [...created.reminders, ...changed.reminders]) {
      expect(endsAt).toBe("2026-12-27T00:00:00.000Z");
    }
  });
});
