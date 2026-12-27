import { beforeEach, describe, expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/ask/route";
import { askCopy } from "@/lib/answer/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { ask, medicine, METFORMIN, ok, PANTOPRAZOLE, SECRET, seed, USER } from "./asking";
import { calling, chats, replying, watchLogs } from "./scripted";

const OTHER_USER = "00000000-0000-4000-8000-000000000002";

const memoryPart = (text = "") => ({ source: "memory", text, medicineIndexes: [] });
const spoken = () =>
  fakes.sarvamCalls().filter(({ operation }) => operation === "speak").map(({ request }) => request.text);

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  watchLogs();
});

describe("compare with an older prescription (#195)", () => {
  test("reports added, changed and missing medicines labelled 'From your history', never 'stopped'", async () => {
    const olderId = await seed({
      person: "Mom",
      createdAt: "2026-11-01T10:00:00.000Z",
      medicines: [
        medicine("Telma", [0, 0, 1], "After", 30, { strength: ok("40 mg") }),
        medicine("Atorva", [0, 0, 1], "After", 30, { strength: ok("10 mg") }),
      ],
    });
    const currentId = await seed({
      person: "Mom",
      createdAt: "2026-12-01T10:00:00.000Z",
      medicines: [
        medicine("Telma", [0, 0, 1], "After", 30, { strength: ok("20 mg") }),
        medicine("Dolo", [1, 0, 1], "After", 5, { strength: ok("650 mg") }),
      ],
    });

    fakes.sarvamChatResponse(
      calling(["get_prescription", {}]),
      calling(["compare_prescriptions", {}]),
      replying("answer", [memoryPart()]),
    );

    const body = await ask(currentId, "Is it the same dose as last time?");

    expect(body.kind).toBe("answer");
    expect(body.parts).toEqual([{ source: "memory", text: body.text, sources: [] }]);
    expect(TEXT.chat.sources.memory).toBe("From your history");
    expect(body.text).toContain("Added: Dolo.");
    expect(body.text).toContain("Changed: Telma (strength 40 mg to 20 mg).");
    expect(body.text).toContain("Not on the new paper: Atorva.");
    expect(body.text.toLowerCase()).not.toContain("stopped");
    expect(spoken()).toEqual([body.text.replaceAll(" mg", " milligram").replace(/[()]/g, "")]);

    // Tool result sent to the model also never says "stopped" and matches the older prescription.
    const toolMessages = chats().flatMap((c) => c.messages.filter((m) => m.role === "tool").map((m) => m.content ?? ""));
    expect(toolMessages.some((msg) => msg.includes(olderId))).toBe(true);
    expect(toolMessages.join(" ").toLowerCase()).not.toContain("stopped");

    expect(await fakeServices.database.listScanTurns(currentId)).toMatchObject([
      { id: body.turnId, kind: "answer", grounded: true, parts: [{ source: "memory", text: body.text, sources: [] }] },
    ]);
  });

  test("never mixes Mom's prescriptions with Dad's or another user's", async () => {
    await seed({
      userId: USER,
      person: "Dad",
      createdAt: "2026-11-01T10:00:00.000Z",
      medicines: [PANTOPRAZOLE],
    });
    await seed({
      userId: OTHER_USER,
      person: "Mom",
      createdAt: "2026-11-01T10:00:00.000Z",
      medicines: [PANTOPRAZOLE],
    });
    const momCurrent = await seed({
      userId: USER,
      person: "Mom",
      createdAt: "2026-12-01T10:00:00.000Z",
      medicines: [METFORMIN],
    });

    fakes.sarvamChatResponse(
      calling(["get_prescription", {}]),
      replying("answer", [memoryPart()]),
    );

    const body = await ask(momCurrent, "Is it the same dose as last time?");

    expect(body).toMatchObject({
      kind: "answer",
      text: askCopy("en-IN").noOlderPrescription("Mom"),
      parts: [{ source: "memory", text: askCopy("en-IN").noOlderPrescription("Mom"), sources: [] }],
    });
    expect(spoken()).toEqual([askCopy("en-IN").noOlderPrescription("Mom")]);
  });

  test("with no label, asks who it is for, saves the answer, then compares", async () => {
    await seed({
      person: "Mom",
      createdAt: "2026-11-01T10:00:00.000Z",
      medicines: [medicine("Metformin", [1, 0, 1], "After", 30, { strength: ok("500 mg") })],
    });
    const currentId = await seed({
      person: null,
      createdAt: "2026-12-01T10:00:00.000Z",
      medicines: [medicine("Metformin", [1, 0, 1], "After", 30, { strength: ok("850 mg") })],
    });

    // Turn 1: asks who it is for.
    fakes.sarvamChatResponse(
      calling(["get_prescription", {}]),
      replying("clarify"),
    );
    const turn1 = await ask(currentId, "Is it the same dose as last time?");
    expect(turn1).toMatchObject({ kind: "clarify", text: askCopy("en-IN").askPerson });

    // Turn 2: user answers "It's for Mom" -> saved on server, then compares!
    fakes.sarvamChatResponse(
      calling(["get_prescription", {}]),
      calling(["compare_prescriptions", {}]),
      replying("answer", [memoryPart()]),
    );
    const turn2 = await ask(currentId, "It's for Mom");

    const updated = await fakeServices.database.findPrescription(currentId);
    expect(updated?.person).toBe("Mom");
    expect(turn2.kind).toBe("answer");
    expect(turn2.text).toContain("Changed: Metformin (strength 500 mg to 850 mg).");
    expect(turn2.parts).toEqual([{ source: "memory", text: turn2.text, sources: [] }]);
  });

  test("says unclear values are unclear and never reports them as a change", async () => {
    await seed({
      person: "Mom",
      createdAt: "2026-11-01T10:00:00.000Z",
      medicines: [medicine("Metformin", [1, 0, 1], "After", 30, { strength: ok("500 mg") })],
    });
    const currentId = await seed({
      person: "Mom",
      createdAt: "2026-12-01T10:00:00.000Z",
      medicines: [
        medicine("Metformin", [1, 0, 1], "After", 30, {
          strength: { value: "850 mg", state: "check" },
          days: { value: 15, state: "check" },
        }),
      ],
    });

    fakes.sarvamChatResponse(
      calling(["get_prescription", {}]),
      calling(["compare_prescriptions", {}]),
      replying("answer", [memoryPart()]),
    );

    const body = await ask(currentId, "Is it the same dose as last time?");

    expect(body.text).toContain("Unclear on the paper (not compared): Metformin (strength, days).");
    expect(body.text).not.toContain("Changed:");
    expect(body.text).not.toContain("500 mg to 850 mg");
  });

  test("rejects a memory part when no history tool succeeded (A8)", async () => {
    const id = await seed({ person: "Mom" });
    fakes.sarvamChatResponse(replying("answer", [memoryPart("Invented history.")]));

    const body = await ask(id, "Is it the same dose as last time?");

    expect(body).toMatchObject({ kind: "no_info", text: askCopy("en-IN").noInfo, parts: [] });
  });

  test.each<[Language, string, string]>([
    ["en-IN", "Is it the same dose as last time?", "Mom"],
    ["hi-IN", "क्या यह पिछली बार जैसी ही खुराक है?", "मम्मी के लिए"],
    ["ta-IN", "கடந்த முறை போலவே அளவு இருக்கிறதா?", "அம்மாவுக்கு"],
  ])("works by text and voice in %s", async (language, question, personReply) => {
    await seed({
      person: "Mom",
      language,
      createdAt: "2026-11-01T10:00:00.000Z",
      medicines: [medicine("Metformin", [1, 0, 1], "After", 30, { strength: ok("500 mg") })],
    });
    const currentId = await seed({
      person: null,
      language,
      createdAt: "2026-12-01T10:00:00.000Z",
      medicines: [medicine("Metformin", [1, 0, 1], "After", 30, { strength: ok("850 mg") })],
    });

    // Voice transcription works for the question.
    const form = new FormData();
    form.set("id", currentId);
    form.set("audio", new Blob(["fake-audio"], { type: "audio/webm" }), "q.webm");
    const sttRes = await askRoute(new Request("http://localhost/api/ask", {
      method: "POST",
      headers: { "x-real-ip": "203.0.113.10", "x-prescription-secret": SECRET },
      body: form,
    }));
    expect(sttRes.status).toBe(200);

    // Turn 1: asks who it is for in the target language.
    fakes.sarvamChatResponse(calling(["get_prescription", {}]), replying("clarify"));
    const turn1 = await ask(currentId, question, { answerLanguage: language });
    expect(turn1.text).toBe(askCopy(language).askPerson);

    // Turn 2: patient replies in their language; saves "Mom" and compares in their language + speaks it.
    fakes.sarvamChatResponse(
      calling(["get_prescription", {}]),
      calling(["compare_prescriptions", {}]),
      replying("answer", [memoryPart()]),
    );
    const turn2 = await ask(currentId, personReply, { answerLanguage: language });
    expect((await fakeServices.database.findPrescription(currentId))?.person).toBe("Mom");
    expect(turn2.kind).toBe("answer");
    expect(turn2.language).toBe(language);
    expect(turn2.audio).toBeTruthy();
    expect(turn2.text).toContain("Metformin");
    expect(turn2.text).toContain("500 mg");
    expect(turn2.text).toContain("850 mg");
    expect(turn2.parts).toEqual([{ source: "memory", text: turn2.text, sources: [] }]);
    expect(spoken().at(-1)).toBe(turn2.text.replaceAll(" mg", " milligram").replace(/[()]/g, ""));
  });
});
