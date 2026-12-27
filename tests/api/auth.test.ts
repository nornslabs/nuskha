import { NextRequest } from "next/server";
import sharp from "sharp";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/ask/route";
import { GET as listConversationsRoute } from "@/app/api/conversations/route";
import { GET as getConversationRoute } from "@/app/api/conversations/[id]/route";
import { GET as demoRoute } from "@/app/api/demo/route";
import { GET as getPrefsRoute, PUT as putPrefsRoute } from "@/app/api/prefs/route";
import { GET as pollScanRoute } from "@/app/api/scan/[id]/route";
import { POST as scanRoute } from "@/app/api/scan/route";
import { loadConversationForUser } from "@/lib/conversations/load";
import { fakeServices, fakes } from "@/lib/fakes";
import { proxy } from "@/proxy";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

let photoSeq = 0;

async function photoFile(name = "rx.jpg") {
  photoSeq += 1;
  const bytes = await sharp({
    create: { width: 120 + (photoSeq % 50), height: 80, channels: 3, background: { r: 245, g: 245, b: 245 } },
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

describe("Supabase Auth & user-owned conversations (#156)", () => {
  test("signed-out API requests return 401", async () => {
    fakes.setUser(null);

    const form = new FormData();
    form.set("file", await photoFile());
    const scanRes = await scanRoute(new Request("http://localhost/api/scan", { method: "POST", body: form }));
    expect(scanRes.status).toBe(401);

    const listRes = await listConversationsRoute(new Request("http://localhost/api/conversations"));
    expect(listRes.status).toBe(401);

    const convRes = await getConversationRoute(
      new Request("http://localhost/api/conversations/00000000-0000-4000-8000-000000000001"),
      { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }) },
    );
    expect(convRes.status).toBe(401);

    const pollRes = await pollScanRoute(
      new Request("http://localhost/api/scan/00000000-0000-4000-8000-000000000001"),
      { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }) },
    );
    expect(pollRes.status).toBe(401);

    const askRes = await askRoute(
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "123", question: "When?" }),
      }),
    );
    expect(askRes.status).toBe(401);

    const demoRes = await demoRoute(new Request("http://localhost/api/demo"));
    expect(demoRes.status).toBe(401);
  });

  test("proxy redirects signed-out /scan and /conversations to /login, allows /app, and blocks /api/*", async () => {
    for (const path of ["/scan", "/conversations"]) {
      const res = await proxy(
        new NextRequest(`http://localhost${path}`, {
          headers: { "x-test-signed-out": "1" },
        }),
      );
      expect(res.status).toBe(307);
      const location = res.headers.get("location") ?? "";
      expect(location).toContain("/login");
      expect(location).toContain(`next=${encodeURIComponent(path)}`);
    }

    const homeRes = await proxy(
      new NextRequest("http://localhost/app", {
        headers: { "x-test-signed-out": "1" },
      }),
    );
    expect(homeRes.status).toBe(200);

    const apiRes = await proxy(
      new NextRequest("http://localhost/api/conversations", {
        headers: { "x-test-signed-out": "1" },
      }),
    );
    expect(apiRes.status).toBe(401);
  });

  test("two accounts see only their own conversations and cannot attach to another user's conversation", async () => {
    const createForUser = async (userId: string, ip: string, conversationId?: string) => {
      const form = new FormData();
      form.set("file", await photoFile());
      form.set("language", "en-IN");
      if (conversationId) form.set("conversation_id", conversationId);
      const res = await scanRoute(
        new Request("http://localhost/api/scan", {
          method: "POST",
          headers: { "x-real-ip": ip, "x-test-user-id": userId },
          body: form,
        }),
      );
      expect(res.status).toBe(201);
      return res.json() as Promise<{ id: string; secret: string; conversationId: string }>;
    };

    const scanA = await createForUser(USER_A, "203.0.113.10");
    const scanB = await createForUser(USER_B, "203.0.113.11");

    const listA = await (
      await listConversationsRoute(
        new Request("http://localhost/api/conversations", {
          headers: { "x-real-ip": "203.0.113.12", "x-test-user-id": USER_A },
        }),
      )
    ).json();
    expect(listA.conversations).toHaveLength(1);
    expect(listA.conversations[0].id).toBe(scanA.conversationId);

    const listB = await (
      await listConversationsRoute(
        new Request("http://localhost/api/conversations", {
          headers: { "x-real-ip": "203.0.113.13", "x-test-user-id": USER_B },
        }),
      )
    ).json();
    expect(listB.conversations).toHaveLength(1);
    expect(listB.conversations[0].id).toBe(scanB.conversationId);

    // User A can read own conversation without secret; User B gets 404
    const getOwnA = await getConversationRoute(
      new Request(`http://localhost/api/conversations/${scanA.conversationId}`, {
        headers: { "x-real-ip": "203.0.113.14", "x-test-user-id": USER_A },
      }),
      { params: Promise.resolve({ id: scanA.conversationId }) },
    );
    expect(getOwnA.status).toBe(200);

    const getCrossB = await getConversationRoute(
      new Request(`http://localhost/api/conversations/${scanA.conversationId}`, {
        headers: { "x-real-ip": "203.0.113.15", "x-test-user-id": USER_B, "x-prescription-secret": scanA.secret },
      }),
      { params: Promise.resolve({ id: scanA.conversationId }) },
    );
    expect(getCrossB.status).toBe(404);

    // User B posting with User A's conversation_id gets a new conversation, not User A's
    const hijackAttempt = await createForUser(USER_B, "203.0.113.16", scanA.conversationId);
    expect(hijackAttempt.conversationId).not.toBe(scanA.conversationId);
  });

  test("prefs GET/PUT persist language and answerMode per user and return 401 when signed out", async () => {
    fakes.setUser(null);
    expect((await getPrefsRoute(new Request("http://localhost/api/prefs"))).status).toBe(401);
    expect(
      (
        await putPrefsRoute(
          new Request("http://localhost/api/prefs", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ language: "hi-IN" }),
          }),
        )
      ).status,
    ).toBe(401);

    fakes.reset();

    const putA = await putPrefsRoute(
      new Request("http://localhost/api/prefs", {
        method: "PUT",
        headers: { "content-type": "application/json", "x-test-user-id": USER_A },
        body: JSON.stringify({ language: "hi-IN", answerMode: "text" }),
      }),
    );
    expect(putA.status).toBe(200);
    expect(await putA.json()).toEqual({ language: "hi-IN", answerMode: "text" });

    const getA = await getPrefsRoute(
      new Request("http://localhost/api/prefs", { headers: { "x-test-user-id": USER_A } }),
    );
    expect(await getA.json()).toEqual({ language: "hi-IN", answerMode: "text" });

    const getB = await getPrefsRoute(
      new Request("http://localhost/api/prefs", { headers: { "x-test-user-id": USER_B } }),
    );
    expect(await getB.json()).toEqual({ language: null, answerMode: "voice" });
  });

  test("loadConversationForUser and session-only follow-up Q&A survive refresh without device secret", async () => {
    const form = new FormData();
    form.set("file", await photoFile());
    form.set("language", "en-IN");
    const scanRes = await scanRoute(
      new Request("http://localhost/api/scan", {
        method: "POST",
        headers: { "x-real-ip": "203.0.113.50", "x-test-user-id": USER_A },
        body: form,
      }),
    );
    expect(scanRes.status).toBe(201);
    const created = (await scanRes.json()) as { id: string; conversationId: string };

    const rx = (await fakeServices.database.findPrescription(created.id))!;
    await fakeServices.database.savePrescription({
      ...rx,
      status: "ready",
      summary: "Ready",
      explanationSummary: "Take Metformin after food.",
    });

    // Simulate a refreshed page / new tab: no x-prescription-secret header, only session user
    const askRes = await askRoute(
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-real-ip": "203.0.113.52",
          "x-test-user-id": USER_A,
        },
        body: JSON.stringify({ id: created.id, question: "When should I take this?" }),
      }),
    );
    expect(askRes.status).toBe(200);

    const loadedA = await loadConversationForUser(created.conversationId, USER_A);
    expect(loadedA).not.toBeNull();
    expect(loadedA!.scans).toHaveLength(1);
    expect(loadedA!.scans[0].explanationSummary).toBe("Take Metformin after food.");
    expect(loadedA!.scans[0].turns).toHaveLength(1);
    expect(loadedA!.scans[0].turns[0].questionText).toBe("When should I take this?");
    expect(loadedA!.scans[0].turns[0].userId).toBe(USER_A);
    expect(loadedA!.scans[0].turns[0].answerAudioUrl).toMatch(/^data:audio\/wav;base64,/);

    // Another user cannot load the conversation
    expect(await loadConversationForUser(created.conversationId, USER_B)).toBeNull();
  });
});
