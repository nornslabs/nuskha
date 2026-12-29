import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { POST as callSummaryRoute } from "@/app/api/calls/[attemptId]/summary/route";
import { GET as activityRoute } from "@/app/api/scan/[id]/activity/route";
import { POST as bookLabRoute } from "@/app/api/tools/book_lab_test/route";
import { POST as checkPriceRoute } from "@/app/api/tools/check_price/route";
import { POST as emergencyRoute } from "@/app/api/tools/escalate_emergency/route";
import { POST as logReadingRoute } from "@/app/api/tools/log_reading/route";
import { POST as recordPurchaseRoute } from "@/app/api/tools/record_purchase/route";
import { runReportSideEffect } from "@/lib/tools/handlers";
import { POST as reportSideEffectRoute } from "@/app/api/tools/report_side_effect/route";
import { POST as requestRefillRoute } from "@/app/api/tools/request_refill/route";
import { POST as setReminderRoute } from "@/app/api/tools/set_reminder_time/route";
import { answerWithLlm } from "@/lib/agent/llm-answer";
import { fakeServices, fakes } from "@/lib/fakes";
import { normalizeReminderTime } from "@/lib/tools/handlers";
import { TOOL_DEFINITIONS } from "@/lib/tools/registry";
import {
  listAppointments,
  listCareOverview,
  listMedicinePurchases,
  listRecentReadings,
  listRefillRequests,
  listSideEffectReports,
  resetFakeToolStore,
} from "@/lib/tools/store";
import { aMedicine, aPrescription } from "../contract/records";
import { chats, saying } from "../agent/scripted";

const USER_A = "00000000-0000-4000-8000-0000000000a1";
const USER_B = "00000000-0000-4000-8000-0000000000b2";

function jsonPost(url: string, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

async function seedScan(userId: string) {
  const conversationId = randomUUID();
  await fakeServices.database.createConversation(conversationId, userId);
  const rx = aPrescription({
    conversationId,
    userId,
    person: "Mom",
    language: "en-IN",
    status: "ready",
    medicines: [aMedicine("Telma 40")],
  });
  await fakeServices.database.savePrescription(rx);
  return { conversationId, rx };
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_LLM_DIRECT", "1");
  vi.stubEnv("TOOL_SECRET", "tool-secret-test");
  fakes.reset();
  resetFakeToolStore();
  fakes.setUser({ id: USER_A });
});

describe("tool definitions", () => {
  test("never expose user_id in any tool schema", () => {
    expect(TOOL_DEFINITIONS).toHaveLength(8);
    for (const def of TOOL_DEFINITIONS) {
      const props = (def.function.parameters as { properties?: Record<string, unknown> }).properties ?? {};
      expect("user_id" in props).toBe(false);
    }
  });
});

describe("seven agentic tool routes", () => {
  test("request_refill checks prescription and isolates by user_id", async () => {
    const { rx } = await seedScan(USER_A);

    const okRes = await requestRefillRoute(
      jsonPost("http://localhost/api/tools/request_refill", {
        scan_id: rx.id,
        medicine: "Telma 40",
        user_id: USER_B, // must be ignored
      }),
    );
    expect(await okRes.json()).toEqual({ ok: true, medicine: "Telma 40", status: "requested" });
    expect(await listRefillRequests(USER_A)).toHaveLength(1);
    expect(await listRefillRequests(USER_B)).toHaveLength(0);

    const missRes = await requestRefillRoute(
      jsonPost("http://localhost/api/tools/request_refill", { scan_id: rx.id, medicine: "Crocin 500" }),
    );
    expect(await missRes.json()).toEqual({ ok: false, reason: "not_on_prescription" });
  });

  test("set_reminder_time validates HH:MM", async () => {
    const bad = await setReminderRoute(jsonPost("http://localhost/api/tools/set_reminder_time", { time: "25:99" }));
    expect(await bad.json()).toMatchObject({ ok: false, reason: "invalid_time" });

    const ok = await setReminderRoute(jsonPost("http://localhost/api/tools/set_reminder_time", { time: "09:00" }));
    expect(await ok.json()).toMatchObject({ ok: true, time: "09:00", updated_reminders: 0 });
  });

  test("set_reminder_time collapses multiple reminders on the same scan without conflicts", async () => {
    const { rx: rxA } = await seedScan(USER_A);
    const { rx: rxB } = await seedScan(USER_A);
    const { rx: rxOther } = await seedScan(USER_B);

    await fakeServices.database.upsertReminder({ userId: USER_A, scanId: rxA.id, timeOfDay: "08:00", enabled: true });
    await fakeServices.database.upsertReminder({ userId: USER_A, scanId: rxA.id, timeOfDay: "20:00", enabled: true });
    await fakeServices.database.upsertReminder({ userId: USER_A, scanId: rxB.id, timeOfDay: "08:00", enabled: true });
    await fakeServices.database.upsertReminder({ userId: USER_A, scanId: rxB.id, timeOfDay: "09:00", enabled: false });
    await fakeServices.database.upsertReminder({ userId: USER_B, scanId: rxOther.id, timeOfDay: "07:00", enabled: true });

    const res = await setReminderRoute(jsonPost("http://localhost/api/tools/set_reminder_time", { time: "09:00" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, time: "09:00", updated_reminders: 2 });

    const remA = await fakeServices.database.getRemindersForScan(rxA.id, USER_A);
    expect(remA).toHaveLength(1);
    expect(remA[0]).toMatchObject({ timeOfDay: "09:00", enabled: true });

    const remB = await fakeServices.database.getRemindersForScan(rxB.id, USER_A);
    expect(remB).toHaveLength(1);
    expect(remB[0]).toMatchObject({ timeOfDay: "09:00", enabled: true });

    const remOther = await fakeServices.database.getRemindersForScan(rxOther.id, USER_B);
    expect(remOther).toHaveLength(1);
    expect(remOther[0]).toMatchObject({ timeOfDay: "07:00", enabled: true });
  });

  test("normalizeReminderTime converts common spoken formats and rejects invalid ones", async () => {
    expect(normalizeReminderTime("09:00")).toBe("09:00");
    expect(normalizeReminderTime("9:00")).toBe("09:00");
    expect(normalizeReminderTime("08.30")).toBe("08:30");
    expect(normalizeReminderTime("9am")).toBe("09:00");
    expect(normalizeReminderTime("9:30 pm")).toBe("21:30");
    expect(normalizeReminderTime("12am")).toBe("00:00");
    expect(normalizeReminderTime("12pm")).toBe("12:00");
    expect(normalizeReminderTime("subah 9 baje")).toBe("09:00");
    expect(normalizeReminderTime("dopahar 2")).toBe("14:00");
    expect(normalizeReminderTime("shaam 6:30")).toBe("18:30");
    expect(normalizeReminderTime("raat 9")).toBe("21:00");
    expect(normalizeReminderTime("25:99")).toBeNull();
    expect(normalizeReminderTime("13pm")).toBeNull();
    expect(normalizeReminderTime("")).toBeNull();

    const { rx } = await seedScan(USER_A);
    await fakeServices.database.upsertReminder({ userId: USER_A, scanId: rx.id, timeOfDay: "08:00", enabled: true });
    const res = await setReminderRoute(jsonPost("http://localhost/api/tools/set_reminder_time", { time: "9:30 pm" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, time: "21:30", updated_reminders: 1 });
  });

  test("report_side_effect logs even if medicine is not on prescription", async () => {
    await seedScan(USER_A);
    const res = await reportSideEffectRoute(
      jsonPost("http://localhost/api/tools/report_side_effect", { medicine: "Unknown Tab", symptom: "dizzy" }),
    );
    expect(await res.json()).toMatchObject({
      ok: true,
      logged: true,
      message: "I have noted this. Please contact your doctor.",
    });
    expect(await listSideEffectReports(USER_A)).toHaveLength(1);
    expect(await listSideEffectReports(USER_B)).toHaveLength(0);
  });

  test("report_side_effect logs without re-escalating during a family call", async () => {
    const { rx } = await seedScan(USER_A);
    const beforeCalls = fakes.sarvamCalls().filter((c) => c.request.callKind === "family").length;

    const result = await runReportSideEffect(
      { medicine: "Telmisartan", symptom: "dizziness" },
      { userId: USER_A, scanId: rx.id, channel: "family_call" },
    );

    expect(result).toMatchObject({ ok: true, logged: true, family_notified: false });
    expect(await listSideEffectReports(USER_A)).toHaveLength(1);
    expect(fakes.sarvamCalls().filter((c) => c.request.callKind === "family")).toHaveLength(beforeCalls);
  });

  test("book_lab_test confirms before booking and returns next_slots", async () => {
    const unconfirmed = await bookLabRoute(
      jsonPost("http://localhost/api/tools/book_lab_test", { test: "CBC", date: "2026-12-30" }),
    );
    expect(await unconfirmed.json()).toMatchObject({
      ok: true,
      booked: false,
      needs_confirmation: true,
      next_slots: expect.any(Array),
    });

    const confirmed = await bookLabRoute(
      jsonPost("http://localhost/api/tools/book_lab_test", { test: "CBC", date: "2026-12-30", confirmed: true }),
    );
    expect(await confirmed.json()).toMatchObject({ ok: true, booked: true, test: "CBC", date: "2026-12-30" });
    expect(await listAppointments(USER_A)).toHaveLength(1);
    expect(await listAppointments(USER_B)).toHaveLength(0);
  });

  test("check_price returns brand and generic prices side by side", async () => {
    const res = await checkPriceRoute(jsonPost("http://localhost/api/tools/check_price", { medicine: "Telma 40" }));
    expect(await res.json()).toMatchObject({
      ok: true,
      medicine: "telma 40",
      brand_price: 220,
      generic_price: 28,
      generic_name: "Telmisartan 40 mg",
    });
  });

  test("log_reading stores reading for authenticated user only", async () => {
    const res = await logReadingRoute(
      jsonPost("http://localhost/api/tools/log_reading", { kind: "bp", value: "120/80" }),
    );
    expect(await res.json()).toMatchObject({ ok: true, kind: "bp", value: "120/80" });
    expect(await listRecentReadings(USER_A)).toHaveLength(1);
    expect(await listRecentReadings(USER_B)).toHaveLength(0);
  });

  test("escalate_emergency is never refused and returns end_call", async () => {
    await seedScan(USER_A);
    const res = await emergencyRoute(
      jsonPost("http://localhost/api/tools/escalate_emergency", { reason: "chest pain" }),
    );
    expect(await res.json()).toMatchObject({
      ok: true,
      escalated: true,
      end_call: true,
      message: "Please go to the nearest hospital or call an ambulance.",
    });
  });

  test("rejects wrong X-Tool-Secret", async () => {
    const res = await checkPriceRoute(
      jsonPost("http://localhost/api/tools/check_price", { medicine: "Telma 40", call_attempt_id: "att-1" }, { "x-tool-secret": "wrong" }),
    );
    expect(res.status).toBe(401);
  });
});

describe("in-process tool loop in chat", () => {
  test("executes request_refill tool call and feeds result back to the model", async () => {
    const { rx } = await seedScan(USER_A);
    fakes.sarvamChatResponse(
      {
        id: "c1",
        choices: [{
          index: 0,
          finish_reason: "tool_calls",
          message: {
            role: "assistant",
            content: null,
            tool_calls: [{ id: "tc-1", type: "function", function: { name: "request_refill", arguments: JSON.stringify({ medicine: "Telma 40" }) } }],
          },
        }],
      },
      saying("Your refill request for Telma 40 has been recorded."),
    );

    const result = await answerWithLlm({
      question: "I've run out of Telma 40",
      language: "en-IN",
      medicines: rx.medicines,
      person: "Mom",
      scan: { id: rx.id, conversationId: rx.conversationId ?? null },
      userId: USER_A,
    });

    expect(result).toMatchObject({ kind: "answer", text: expect.stringContaining("Telma 40") });
    expect(await listRefillRequests(USER_A)).toHaveLength(1);
    expect(chats()).toHaveLength(2);
    expect(chats()[1].messages.at(-1)).toMatchObject({
      role: "tool",
      tool_call_id: "tc-1",
    });
  });
});

describe("per-call summary endpoint", () => {
  test("summarises one connected call with audio and regenerates on second tap", async () => {
    const { rx } = await seedScan(USER_A);
    const attemptId = `att-${randomUUID().slice(0, 8)}`;
    await fakeServices.database.saveCallAttempt({
      attemptId,
      prescriptionId: rx.id,
      userId: USER_A,
      kind: "patient",
      webhookSecret: "sec",
      retryCount: 0,
      status: "connected",
      duration: 45,
      transcript: [
        { role: "agent", content: "Did you take your medicine today?" },
        { role: "user", content: "Yes, I took it." },
      ],
      variables: { took_medicine: "yes" },
      taken: "yes",
      medicine: null,
      sideEffect: false,
      wantsCallback: false,
      scheduledFor: null,
      createdAt: new Date().toISOString(),
      processedAt: new Date().toISOString(),
    });
    fakes.sarvamChatResponse(
      saying("The agent asked if the medicine was taken. The patient confirmed yes. Confirm with your doctor or pharmacist."),
      saying("Updated call summary. The patient took the medicine. Confirm with your doctor or pharmacist."),
    );

    const first = await callSummaryRoute(
      new Request(`http://localhost/api/calls/${attemptId}/summary`, { method: "POST" }),
      { params: Promise.resolve({ attemptId }) },
    );
    expect(first.status).toBe(200);
    const firstBody = await first.json();
    expect(firstBody.ok).toBe(true);
    expect(firstBody.summary).toContain("patient confirmed yes");
    expect(firstBody.generatedAt).toBeTruthy();

    const second = await callSummaryRoute(
      new Request(`http://localhost/api/calls/${attemptId}/summary`, { method: "POST" }),
      { params: Promise.resolve({ attemptId }) },
    );
    expect(second.status).toBe(200);
    const secondBody = await second.json();
    expect(secondBody.summary).toContain("Updated call summary");
  });

  test("returns call not answered when a call has no transcript", async () => {
    const { rx } = await seedScan(USER_A);
    const attemptId = `att-${randomUUID().slice(0, 8)}`;
    await fakeServices.database.saveCallAttempt({
      attemptId,
      prescriptionId: rx.id,
      userId: USER_A,
      kind: "patient",
      webhookSecret: "sec",
      retryCount: 0,
      status: "no_answer",
      duration: 0,
      transcript: null,
      variables: null,
      taken: null,
      medicine: null,
      sideEffect: false,
      wantsCallback: false,
      scheduledFor: null,
      createdAt: new Date().toISOString(),
      processedAt: null,
    });

    const res = await callSummaryRoute(
      new Request(`http://localhost/api/calls/${attemptId}/summary`, { method: "POST" }),
      { params: Promise.resolve({ attemptId }) },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: false,
      reason: "no_transcript",
      summary: "call not answered",
    });
  });

  test("blocks another user from reading or summarising the call", async () => {
    const { rx } = await seedScan(USER_A);
    const attemptId = `att-${randomUUID().slice(0, 8)}`;
    await fakeServices.database.saveCallAttempt({
      attemptId,
      prescriptionId: rx.id,
      userId: USER_A,
      kind: "patient",
      webhookSecret: "sec",
      retryCount: 0,
      status: "connected",
      duration: 30,
      transcript: [{ role: "user", content: "Hello" }],
      variables: null,
      taken: null,
      medicine: null,
      sideEffect: false,
      wantsCallback: false,
      scheduledFor: null,
      createdAt: new Date().toISOString(),
      processedAt: null,
    });
    fakes.setUser({ id: USER_B });

    const res = await callSummaryRoute(
      new Request(`http://localhost/api/calls/${attemptId}/summary`, { method: "POST" }),
      { params: Promise.resolve({ attemptId }) },
    );
    expect(res.status).toBe(404);
  });
});

describe("care activity endpoint", () => {
  test("requires auth, isolates by user, and returns latest tool actions", async () => {
    const { rx } = await seedScan(USER_A);
    await fakeServices.database.upsertReminder({ userId: USER_A, scanId: rx.id, timeOfDay: "09:00", enabled: true });
    await requestRefillRoute(
      jsonPost("http://localhost/api/tools/request_refill", { scan_id: rx.id, medicine: "Telma 40" }),
    );
    await logReadingRoute(
      jsonPost("http://localhost/api/tools/log_reading", { kind: "sugar", value: "142" }),
    );

    const okRes = await activityRoute(
      new Request(`http://localhost/api/scan/${rx.id}/activity`),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.reminderTimes).toEqual(["09:00"]);
    expect(body.refills).toHaveLength(1);
    expect(body.readings).toHaveLength(1);
    expect(body.readings[0]).toMatchObject({ kind: "sugar", value: "142" });

    fakes.setUser({ id: USER_B });
    const otherRes = await activityRoute(
      new Request(`http://localhost/api/scan/${rx.id}/activity`),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(otherRes.status).toBe(200);
    expect(await otherRes.json()).toEqual({
      reminderTimes: [],
      refills: [],
      appointments: [],
      sideEffects: [],
      readings: [],
    });

    fakes.setUser(null);
    const unauthRes = await activityRoute(
      new Request(`http://localhost/api/scan/${rx.id}/activity`),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(unauthRes.status).toBe(401);
  });
});

describe("record_purchase tool", () => {
  test("sets, adds, rejects unknown medicines, isolates users, and appears in care overview", async () => {
    const rx = aPrescription({
      userId: USER_A,
      medicines: [
        {
          ...aMedicine("Ascoril"),
          boxes: { value: [1, 0, 1], state: "ok" },
          timesPerDay: { value: 2, state: "ok" },
          days: { value: 5, state: "ok" },
          form: { value: "tablet", state: "ok" },
        },
      ],
    });
    await fakeServices.database.savePrescription(rx);

    fakes.setUser({ id: USER_A });
    const setRes = await recordPurchaseRoute(
      jsonPost("http://localhost/api/tools/record_purchase", {
        scan_id: rx.id,
        medicine: "Ascoril",
        quantity: 8,
        mode: "set",
      }),
    );
    expect(setRes.status).toBe(200);
    expect(await setRes.json()).toMatchObject({
      ok: true,
      medicine: "Ascoril",
      requiredQty: 10,
      boughtQty: 8,
      remainingQty: 2,
      unit: "tablets",
    });

    const addRes = await recordPurchaseRoute(
      jsonPost("http://localhost/api/tools/record_purchase", {
        scan_id: rx.id,
        medicine: "Ascoril",
        quantity: 2,
        mode: "add",
      }),
    );
    expect(await addRes.json()).toMatchObject({
      ok: true,
      requiredQty: 10,
      boughtQty: 10,
      remainingQty: 0,
    });

    const unknownRes = await recordPurchaseRoute(
      jsonPost("http://localhost/api/tools/record_purchase", {
        scan_id: rx.id,
        medicine: "NoSuchMed",
        quantity: 5,
      }),
    );
    expect(await unknownRes.json()).toMatchObject({
      ok: false,
      reason: "not_on_prescription",
    });

    expect(await listMedicinePurchases(USER_A)).toHaveLength(1);
    expect(await listMedicinePurchases(USER_B)).toHaveLength(0);
    expect((await listCareOverview(USER_A)).purchases).toHaveLength(1);
  });
});
