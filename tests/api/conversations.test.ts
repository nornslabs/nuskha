import sharp from "sharp";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { GET as listConversationsRoute } from "@/app/api/conversations/route";
import { GET as getConversationRoute } from "@/app/api/conversations/[id]/route";
import { GET as getPrefsRoute, PATCH as patchPrefsRoute } from "@/app/api/prefs/route";
import { POST as scanRoute } from "@/app/api/scan/route";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import { aMedicine } from "../contract/records";

async function photoFile(name = "rx.jpg") {
  const bytes = await sharp({
    create: { width: 120, height: 80, channels: 3, background: { r: 245, g: 245, b: 245 } },
  })
    .jpeg()
    .toBuffer();
  return new File([Uint8Array.from(bytes)], name, { type: "image/jpeg" });
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  fakes.reset();
});

describe("Multi-scan conversations API", () => {
  test("POST /api/scan attaches to existing conversation_id and GET /api/conversations/:id returns scans newest first with comparison", async () => {
    // First upload creates a conversation
    const form1 = new FormData();
    form1.set("file", await photoFile("rx1.jpg"));
    form1.set("language", "en-IN");
    const res1 = await scanRoute(
      new Request("http://localhost/api/scan", {
        method: "POST",
        headers: { "x-real-ip": "203.0.113.90" },
        body: form1,
      }),
    );
    expect(res1.status).toBe(201);
    const body1 = await res1.json();
    expect(typeof body1.conversationId).toBe("string");

    // Second upload with conversation_id reuses the same conversation
    const form2 = new FormData();
    form2.set("file", await photoFile("rx2.jpg"));
    form2.set("language", "en-IN");
    form2.set("conversation_id", body1.conversationId);
    const res2 = await scanRoute(
      new Request("http://localhost/api/scan", {
        method: "POST",
        headers: { "x-real-ip": "203.0.113.91" },
        body: form2,
      }),
    );
    expect(res2.status).toBe(201);
    const body2 = await res2.json();
    expect(body2.conversationId).toBe(body1.conversationId);

    // Seed extracted medicines & a turn so GET /api/conversations/:id returns comparison + turns
    expect(state.conversations.size).toBe(1);
    const rx1 = (await fakeServices.database.findPrescription(body1.id))!;
    const rx2 = (await fakeServices.database.findPrescription(body2.id))!;
    expect(rx1.conversationId).toBe(body1.conversationId);
    expect(rx2.conversationId).toBe(body1.conversationId);
    await fakeServices.database.savePrescription({
      ...rx1,
      createdAt: "2026-12-25T10:00:00.000Z",
      status: "ready",
      medicines: [{ ...aMedicine("Metformin"), strength: { value: "500 mg", state: "ok" } }],
    });
    await fakeServices.database.savePrescription({
      ...rx2,
      createdAt: "2026-12-25T11:00:00.000Z",
      status: "ready",
      medicines: [{ ...aMedicine("Metformin"), strength: { value: "850 mg", state: "ok" } }],
    });
    await fakeServices.database.saveScanTurn({
      scanId: rx1.id,
      questionText: "When to take Metformin?",
      answerText: "After food.",
      answerAudioUrl: null,
      grounded: true,
    });

    const convRes = await getConversationRoute(
      new Request(`http://localhost/api/conversations/${body1.conversationId}`, {
        headers: { "x-real-ip": "203.0.113.92", "x-prescription-secret": body2.secret },
      }),
      { params: Promise.resolve({ id: body1.conversationId }) },
    );
    expect(convRes.status).toBe(200);
    const conv = await convRes.json();
    expect(conv.id).toBe(body1.conversationId);
    expect(conv.scans).toHaveLength(2);
    expect(conv.scans[0].id).toBe(rx2.id); // newest first
    expect(conv.scans[1].id).toBe(rx1.id);
    expect(conv.scans[1].turns).toHaveLength(1);
    expect(conv.comparison?.hasMismatch).toBe(true);
    expect(conv.comparison?.spokenLine).toContain("Same medicine, different strength");
  });

  test("two scans posted with no conversation_id produce two conversation rows; one with conversation_id joins it", async () => {
    const post = async (name: string, ip: string, conversationId?: string) => {
      const form = new FormData();
      form.set("file", await photoFile(name));
      form.set("language", "en-IN");
      if (conversationId) form.set("conversation_id", conversationId);
      const res = await scanRoute(
        new Request("http://localhost/api/scan", {
          method: "POST",
          headers: { "x-real-ip": ip },
          body: form,
        }),
      );
      expect(res.status).toBe(201);
      return res.json() as Promise<{ id: string; secret: string; conversationId: string }>;
    };

    const first = await post("home1.jpg", "203.0.113.93");
    const second = await post("home2.jpg", "203.0.113.94");
    expect(second.conversationId).not.toBe(first.conversationId);
    expect(state.conversations.size).toBe(2);

    const joined = await post("followup.jpg", "203.0.113.95", first.conversationId);
    expect(joined.conversationId).toBe(first.conversationId);
    expect(state.conversations.size).toBe(2);

    const rx1 = await fakeServices.database.findPrescription(first.id);
    const rx2 = await fakeServices.database.findPrescription(second.id);
    const rxJoined = await fakeServices.database.findPrescription(joined.id);
    expect(rx1?.conversationId).toBe(first.conversationId);
    expect(rxJoined?.conversationId).toBe(first.conversationId);
    expect(rx2?.conversationId).toBe(second.conversationId);
  });

  test("session cookie persists user prefs and scopes conversation list and reads without secret", async () => {
    // First GET /api/prefs issues an httpOnly session cookie.
    const prefsInit = await getPrefsRoute(new Request("http://localhost/api/prefs"));
    expect(prefsInit.status).toBe(200);
    const setCookie = prefsInit.headers.get("set-cookie");
    expect(setCookie).toContain("nuskha_session=");
    expect(setCookie).toContain("HttpOnly");
    const cookieHeader = setCookie!.split(";")[0];

    const initBody = await prefsInit.json();
    expect(initBody.hasSavedPrefs).toBe(false);

    // PATCH /api/prefs saves language and answer mode in DB for this session.
    const prefsSave = await patchPrefsRoute(
      new Request("http://localhost/api/prefs", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ language: "hi-IN", answerMode: "text" }),
      }),
    );
    expect(prefsSave.status).toBe(200);
    const savedBody = await prefsSave.json();
    expect(savedBody.hasSavedPrefs).toBe(true);
    expect(savedBody.prefs.language).toBe("hi-IN");
    expect(savedBody.prefs.answerMode).toBe("text");

    // Upload from home with the session cookie creates a conversation scoped to that session.
    const form = new FormData();
    form.set("file", await photoFile("session-rx.jpg"));
    form.set("language", "hi-IN");
    const scanRes = await scanRoute(
      new Request("http://localhost/api/scan", {
        method: "POST",
        headers: { "x-real-ip": "203.0.113.96", cookie: cookieHeader },
        body: form,
      }),
    );
    expect(scanRes.status).toBe(201);
    const scanBody = await scanRes.json();

    // GET /api/conversations returns only this session's conversations.
    const listRes = await listConversationsRoute(
      new Request("http://localhost/api/conversations", {
        headers: { "x-real-ip": "203.0.113.97", cookie: cookieHeader },
      }),
    );
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.conversations).toHaveLength(1);
    expect(listBody.conversations[0].id).toBe(scanBody.conversationId);

    // GET /api/conversations/:id works with the session cookie alone and returns prefs.
    const convRes = await getConversationRoute(
      new Request(`http://localhost/api/conversations/${scanBody.conversationId}`, {
        headers: { "x-real-ip": "203.0.113.98", cookie: cookieHeader },
      }),
      { params: Promise.resolve({ id: scanBody.conversationId }) },
    );
    expect(convRes.status).toBe(200);
    const conv = await convRes.json();
    expect(conv.id).toBe(scanBody.conversationId);
    expect(conv.prefs.language).toBe("hi-IN");
    expect(conv.prefs.answerMode).toBe("text");

    // A different session cannot list or read the first session's conversation.
    const otherListRes = await listConversationsRoute(
      new Request("http://localhost/api/conversations", {
        headers: { "x-real-ip": "203.0.113.99" },
      }),
    );
    expect((await otherListRes.json()).conversations).toHaveLength(0);

    const otherReadRes = await getConversationRoute(
      new Request(`http://localhost/api/conversations/${scanBody.conversationId}`, {
        headers: { "x-real-ip": "203.0.113.100" },
      }),
      { params: Promise.resolve({ id: scanBody.conversationId }) },
    );
    expect(otherReadRes.status).toBe(404);
  });
});
