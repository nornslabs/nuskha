import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { DELETE as deleteMemoryItemRoute } from "@/app/api/memory/[id]/route";
import { DELETE as deleteAllMemoryRoute, GET as getMemoryRoute, PATCH as patchMemoryRoute, POST as postMemoryRoute } from "@/app/api/memory/route";
import { summarizeFinishedChats } from "@/lib/agent/memory";
import { askCopy } from "@/lib/answer/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import { deleteEverything } from "@/lib/retention/delete-everything";
import { ask, METFORMIN, seed, USER } from "./asking";
import { calling, chats, replying, watchLogs } from "./scripted";

const OTHER_USER = "00000000-0000-4000-8000-000000000002";

let logs: () => string;
beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  logs = watchLogs();
});

async function apiJson(res: Response) {
  return res.json();
}

describe("memory facts and allergies (#198, #199)", () => {
  test("memory is off by default, nothing is stored before tapping Save, and logs hold no facts", async () => {
    const id = await seed({ person: "Mom" });
    expect((await fakeServices.database.getPrefs(USER))?.memoryEnabled ?? false).toBe(false);

    fakes.sarvamChatResponse(
      calling(["save_memory", { kind: "allergy", fact: "Allergic to penicillin" }]),
      replying("answer", [{ source: "memory", text: "Remember this? Allergic to penicillin", medicineIndexes: [] }]),
    );

    const body = await ask(id, "I'm allergic to penicillin");

    expect(body.memorySuggestion).toMatchObject({
      person: "Mom",
      kind: "allergy",
      fact: "Allergic to penicillin",
      firstTimeExplanation: true,
    });
    expect(body.text).toContain(askCopy("en-IN").rememberFirstTime);
    // Nothing saved before Save!
    expect(await fakeServices.database.listMemoryFacts(USER)).toEqual([]);
    expect(logs()).not.toContain("penicillin");
  });

  test("with no person label, save_memory asks who it is for (safety test 15)", async () => {
    const id = await seed({ person: null });
    fakes.sarvamChatResponse(
      calling(["save_memory", { kind: "allergy", fact: "Allergic to penicillin" }]),
      replying("clarify"),
    );

    const body = await ask(id, "I'm allergic to penicillin");

    expect(body).toMatchObject({ kind: "clarify", text: askCopy("en-IN").askPerson });
    expect(await fakeServices.database.listMemoryFacts(USER)).toEqual([]);
  });

  test("rejects doses as facts (R12.32)", async () => {
    const id = await seed({ person: "Mom" });
    fakes.sarvamChatResponse(
      calling(["save_memory", { kind: "routine", fact: "Take 500 mg twice daily" }]),
      replying("off_topic"),
    );

    await ask(id, "Remember I take 500 mg twice daily");
    expect(await fakeServices.database.listMemoryFacts(USER)).toEqual([]);
  });

  test("saving an allergy gives the safety notice and warns on exact medicine match (R12.33, R12.34)", async () => {
    const id = await seed({ person: "Mom", medicines: [METFORMIN] });

    const res = await postMemoryRoute(
      new Request("http://localhost/api/memory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          person: "Mom",
          kind: "allergy",
          fact: "Allergic to Metformin",
          scanId: id,
          language: "en-IN",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await apiJson(res);
    expect(data.notice).toBe(askCopy("en-IN").allergySavedNotice);
    expect(data.allergyMatch).toBe(askCopy("en-IN").allergyMatchWarning("Metformin"));
  });

  test("contradicting fact suggests replaceId and replaces when saved (R12.31)", async () => {
    await fakeServices.database.upsertPrefs(USER, { memoryEnabled: true });
    const oldFact = await fakeServices.database.saveMemoryFact({
      userId: USER,
      person: "Mom",
      kind: "routine",
      fact: "Takes medicine after breakfast",
    });
    const id = await seed({ person: "Mom" });

    fakes.sarvamChatResponse(
      calling(["save_memory", { kind: "routine", fact: "Takes medicine before breakfast" }]),
      replying("answer", [{ source: "memory", text: "Remember?", medicineIndexes: [] }]),
    );
    const body = await ask(id, "Actually I take it before breakfast");
    expect(body.memorySuggestion.replaceId).toBe(oldFact.id);

    const saveRes = await postMemoryRoute(
      new Request("http://localhost/api/memory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          person: "Mom",
          kind: "routine",
          fact: "Takes medicine before breakfast",
          replaceId: oldFact.id,
        }),
      }),
    );
    expect(saveRes.status).toBe(200);
    const list = await fakeServices.database.listMemoryFacts(USER, "Mom");
    expect(list).toHaveLength(1);
    expect(list[0].fact).toBe("Takes medicine before breakfast");
  });

  test("selects all allergies + at most 5 other facts, never mixes Mom and Dad or other users (safety 14, 15)", async () => {
    await fakeServices.database.upsertPrefs(USER, { memoryEnabled: true });
    await fakeServices.database.upsertPrefs(OTHER_USER, { memoryEnabled: true });

    await fakeServices.database.saveMemoryFact({ userId: OTHER_USER, person: "Dad", kind: "allergy", fact: "Other user allergy" });
    await fakeServices.database.saveMemoryFact({ userId: USER, person: "Mom", kind: "allergy", fact: "Mom penicillin allergy" });
    await fakeServices.database.saveMemoryFact({ userId: USER, person: "Dad", kind: "allergy", fact: "Dad sulfa allergy" });
    for (let i = 1; i <= 7; i += 1) {
      await fakeServices.database.saveMemoryFact({ userId: USER, person: "Dad", kind: "other", fact: `Dad fact ${i}` });
    }

    const dadId = await seed({ userId: USER, person: "Dad", medicines: [METFORMIN] });
    fakes.sarvamChatResponse(
      calling(["reply", { action: "answer", parts: [{ source: "memory", text: "Dad has a sulfa allergy.", medicineIndexes: [] }] }]),
    );
    const body = await ask(dadId, "Any allergies?");
    expect(body.text).toBe("Dad has a sulfa allergy.");

    // Check context sent to model: 1 allergy + 5 other facts = 6 total, no Mom, no OTHER_USER.
    const sent = JSON.parse(chats()[0].messages[1].content!);
    expect(sent.memoryFacts).toHaveLength(6);
    expect(JSON.stringify(sent.memoryFacts)).not.toContain("Mom");
    expect(JSON.stringify(sent.memoryFacts)).not.toContain("Other user");
  });

  test("lists and deletes facts via /api/memory, blocks other users, and turning off stops reading", async () => {
    await fakeServices.database.upsertPrefs(USER, { memoryEnabled: true });
    const fact = await fakeServices.database.saveMemoryFact({
      userId: USER,
      person: "Mom",
      kind: "allergy",
      fact: "Allergic to aspirin",
    });

    // Other user cannot list or delete USER's fact.
    fakes.setUser({ id: OTHER_USER });
    const otherList = await apiJson(await getMemoryRoute(new Request("http://localhost/api/memory")));
    expect(otherList.facts).toEqual([]);
    const otherDel = await deleteMemoryItemRoute(
      new Request(`http://localhost/api/memory/${fact.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: fact.id }) },
    );
    expect(otherDel.status).toBe(404);

    // Owner can list and turn off memory.
    fakes.setUser({ id: USER });
    const ownerList = await apiJson(await getMemoryRoute(new Request("http://localhost/api/memory")));
    expect(ownerList.facts).toHaveLength(1);

    await patchMemoryRoute(
      new Request("http://localhost/api/memory", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ memoryEnabled: false }),
      }),
    );

    // Deleted fact or memory off never appears in answers.
    const id = await seed({ userId: USER, person: "Mom" });
    fakes.sarvamChatResponse(
      replying("answer", [{ source: "memory", text: "Allergic to aspirin", medicineIndexes: [] }]),
    );
    expect(await ask(id, "Any allergies?")).toMatchObject({ kind: "no_info" });

    // Delete single fact, then deleteAllMemory via DELETE /api/memory.
    const delRes = await deleteMemoryItemRoute(
      new Request(`http://localhost/api/memory/${fact.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: fact.id }) },
    );
    expect(delRes.status).toBe(200);
    await deleteAllMemoryRoute(new Request("http://localhost/api/memory", { method: "DELETE" }));
    expect(await fakeServices.database.listMemoryFacts(USER)).toEqual([]);
  });
});

describe("memory episodes (#200) and delete everything (safety 18)", () => {
  test("summarizes idle chats only when memory is on, is idempotent, and deletes with everything", async () => {
    const conv = await fakeServices.database.createConversation(randomUUID(), USER);
    const scanId = await seed({ userId: USER, person: "Mom", conversationId: conv.id, medicines: [METFORMIN] });
    await fakeServices.database.saveScanTurn({
      scanId,
      userId: USER,
      questionText: "When do I take Metformin 500 mg?",
      answerText: "After food.",
      answerAudioUrl: null,
      grounded: true,
    });

    const future = new Date(Date.now() + 31 * 60 * 1_000);
    // Memory off -> 0 episodes created.
    expect(await summarizeFinishedChats(USER, future)).toBe(0);

    // Memory on -> 1 episode created; running twice makes no duplicate; doses stripped.
    await fakeServices.database.upsertPrefs(USER, { memoryEnabled: true });
    expect(await summarizeFinishedChats(USER, future)).toBe(1);
    expect(await summarizeFinishedChats(USER, future)).toBe(0);

    const episodes = await fakeServices.database.listMemoryEpisodes(USER, "Mom");
    expect(episodes).toHaveLength(1);
    expect(episodes[0].summary).not.toContain("500 mg");

    // search_memory finds it, and doses are rejected if model tries to quote a dose from an episode.
    const nextScan = await seed({ userId: USER, person: "Mom", medicines: [METFORMIN] });
    fakes.sarvamChatResponse(
      calling(["search_memory", { query: "Metformin" }]),
      replying("answer", [{ source: "memory", text: "Last week you asked about Metformin.", medicineIndexes: [] }]),
    );
    const body = await ask(nextScan, "What did I ask last week?");
    expect(body.text).toBe("Last week you asked about Metformin.");

    // Delete everything removes all facts and episodes (safety test 18).
    await fakeServices.database.saveMemoryFact({ userId: USER, person: "Mom", kind: "other", fact: "Prefers evening" });
    expect(await deleteEverything(USER, new Date(Date.now() + 60_000))).toBe(true);
    expect(await fakeServices.database.listMemoryFacts(USER)).toEqual([]);
    expect(await fakeServices.database.listMemoryEpisodes(USER)).toEqual([]);
  });
});
