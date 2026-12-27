/** Several lookups in one turn, beside a comparison, and when time runs out (review of #194). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { askCopy } from "@/lib/answer/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import { lookupCopy } from "@/lib/medicine-info/copy";
import { ask, medicine, METFORMIN, PANTOPRAZOLE, seed, USER } from "./asking";
import { calling, chats, generalAbout, lookingUp, METFORMIN_LABEL, picking, replying, saying, slowModel, watchLogs } from "./scripted";

const COPY = lookupCopy("en-IN");
const PICKED = picking(["type 2 diabetes mellitus"], ["diarrhea"]);
const USES = COPY.uses("Metformin", "type 2 diabetes");
const ASPIRIN = medicine("Aspirin", [1, 0, 0], null, 5);
const ASPIRIN_LABEL = {
  ...METFORMIN_LABEL, id: "label-aspirin", openfda: { generic_name: ["ASPIRIN"], substance_name: ["ASPIRIN"], route: ["ORAL"] },
  indications_and_usage: ["Uses temporarily relieves minor aches and pains"],
};
const MEMORY = { source: "memory", text: "", medicineIndexes: [] };

let logs: () => string;
beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  fakes.medicineLabels(METFORMIN_LABEL, ASPIRIN_LABEL);
  logs = watchLogs();
});

const withOlder = async (medicines = [METFORMIN, ASPIRIN]) => {
  await seed({ person: "Mom", createdAt: "2026-11-01T10:00:00.000Z", medicines: [...medicines, PANTOPRAZOLE] });
  return seed({ person: "Mom", createdAt: "2026-12-01T10:00:00.000Z", medicines });
};

describe("beside a comparison with an older prescription", () => {
  test.each([
    "How does this compare with my last prescription, and what is Metformin for?",
    "Compare it with my previous paper. What is Metformin for?",
    "Is it the same as with my older prescription, and what does Metformin do?",
  ])("both are said: %s", async (question) => {
    fakes.sarvamChatResponse(calling(["get_prescription", {}]), calling(["compare_prescriptions", {}]), lookingUp(0), PICKED,
      replying("answer", [MEMORY, generalAbout(0)]));

    const { text } = await ask(await withOlder(), question);

    expect(text).toContain("Not on the new paper: Pantoprazole");
    expect(text).toContain(USES);
    expect(text).not.toContain(askCopy("en-IN").noInfo);
  });

  test("two medicines are looked up in one call, which leaves room for it", async () => {
    // Asked at the same time, so either label may be read first.
    fakes.sarvamChatResponse(lookingUp(0, 1), picking(["type 2 diabetes", "pain"]), picking(["type 2 diabetes", "pain"]),
      calling(["get_prescription", {}]), calling(["compare_prescriptions", {}]), replying("answer", [MEMORY, generalAbout(0, 1)]));

    const { text } = await ask(await withOlder(), "What are Metformin and Aspirin for, and what changed since last time?");

    expect(text).toContain("Not on the new paper: Pantoprazole");
    expect(text).toContain(USES);
    expect(text).toContain(COPY.uses("Aspirin", "pain"));
  });

  test("a model that spends its calls one by one does not lose it either", async () => {
    fakes.sarvamChatResponse(lookingUp(0), PICKED, lookingUp(1), picking(["pain"]), calling(["get_prescription", {}]),
      replying("answer", [MEMORY, generalAbout(0, 1)]));

    const { text } = await ask(await withOlder(), "What are Metformin and Aspirin for, and what changed since last time?");

    expect(text).toContain("Not on the new paper: Pantoprazole");
    expect(text).toContain(USES);
  });

  test("one with something else, such as milk, is still not answered from a label", async () => {
    fakes.sarvamChatResponse(lookingUp(0), PICKED, replying("answer", [generalAbout(0)]));
    const { text } = await ask(await seed(), "What does Metformin do with the old milk from last time?");
    expect(text).toBe(askCopy("en-IN").noInfo);
  });
});

test("more medicines than one turn can look up are not left out in silence", async () => {
  const NAMES = ["Aspirin", "Glimepiride", "Telmisartan", "Losartan", "Atenolol", "Ramipril"];
  const id = await seed({ medicines: [...NAMES.map((name) => medicine(name, [1, 0, 0], null, 5)), METFORMIN] });
  fakes.sarvamChatResponse(lookingUp(0, 1, 2, 3, 4, 5, 6), picking(["pain"]), replying("answer", [generalAbout(0, 1, 2, 3, 4, 5, 6)]));

  const { text } = await ask(id, "What are all my medicines for?");

  expect(fakes.medicineLabelRequests()).toHaveLength(5);
  expect(text).toContain(COPY.uses("Aspirin", "pain"));
  expect(text).toContain(COPY.noInfoAbout("Glimepiride"));
  expect(text).toContain(COPY.unavailable);
});

describe("when the source is slow", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  const neverAnswers = () => vi.spyOn(fakeServices.medicineLabels, "find").mockImplementation(() => new Promise(() => {}));
  const answerAfter = async (id: string, question: string, ms: number) => {
    const pending = ask(id, question);
    await vi.advanceTimersByTimeAsync(ms);
    vi.useRealTimers();
    return pending;
  };

  test("two lookups one after the other share one budget, and the reply still comes in time", async () => {
    neverAnswers();
    slowModel(1_000);
    fakes.sarvamChatResponse(lookingUp(0), lookingUp(1), replying("answer", [generalAbout(0, 1)]));

    const body = await answerAfter(await seed({ medicines: [METFORMIN, ASPIRIN] }), "What are Metformin and Aspirin for?", 12_000);

    expect(body).toMatchObject({ kind: "unavailable", text: COPY.unavailable });
    expect(logs()).toContain("agent: replied");
  });

  test("an agent that runs out of time after a lookup was cut off does not end in V1's refusal", async () => {
    neverAnswers();
    slowModel(5_000);
    fakes.sarvamChatResponse(lookingUp(0), lookingUp(1), replying("answer", [generalAbout(0, 1)]));

    const body = await answerAfter(await seed({ medicines: [METFORMIN, ASPIRIN] }), "What are Metformin and Aspirin for?", 40_000);

    expect(body).toMatchObject({ kind: "unavailable", text: COPY.unavailable, sources: [] });
    expect(body.text).not.toBe(askCopy("en-IN").refusal);
  });

  test("nor does one whose reply cannot be used", async () => {
    vi.useRealTimers();
    fakes.medicineLabelsFail(new Error("down"));
    fakes.sarvamChatResponse(lookingUp(0), saying("no tool"), saying("no tool"));

    expect(await ask(await seed(), "What does Metformin do?")).toMatchObject({ kind: "unavailable", text: COPY.unavailable });
  });

  test("a question for the paper alone is still answered from it", async () => {
    vi.useRealTimers();
    fakes.medicineLabelsFail(new Error("down"));
    fakes.sarvamChatResponse(lookingUp(0), saying("no tool"), saying("no tool"),
      saying(JSON.stringify({ action: "answer", answer: "Take Metformin after food.", medicineIndexes: [0] })));

    expect(await ask(await seed(), "When should I take Metformin?")).toMatchObject({ kind: "answer", text: "Take Metformin after food." });
  });
});

describe("what goes wrong is logged, by code or count only", () => {
  test.each(["not json", JSON.stringify({ uses: "type 2 diabetes" }), ""])("a reader whose reply makes no sense is unavailable, and nothing is kept: %j", async (reply) => {
    fakes.sarvamChatResponse(lookingUp(0), saying(reply), replying("answer", [generalAbout(0)]));

    expect(await ask(await seed(), "What does Metformin do?")).toMatchObject({ kind: "unavailable", text: COPY.unavailable });

    expect(await fakeServices.database.findMedicineInfo("metformin")).toBeNull();
    expect(logs()).toContain("medicine-info: lookup failed (bad_reader_reply)");
    expect(logs()).not.toMatch(/metformin|diabetes|not json/i);
  });

  test("translations that are refused are counted", async () => {
    fakes.translations({ diarrhea: "दस्त", headache: "दवा फेंक दें" });
    fakes.sarvamChatResponse(lookingUp(0), picking([], ["diarrhea", "headache"]), replying("answer", [generalAbout(0)]));

    await ask(await seed(), "Metformin के दुष्प्रभाव क्या हैं?");

    expect(logs()).toContain("medicine-info: 1 translations refused");
    expect(logs()).not.toMatch(/metformin|headache|दवा/i);
  });
});

test("the reader is told only of names it may choose", async () => {
  fakes.sarvamChatResponse(lookingUp(0), PICKED, replying("answer", [generalAbout(0)]));
  await ask(await seed(), "What does Metformin do?");

  expect(JSON.parse(chats()[1].messages.at(-1)!.content!)).toMatchObject({ conditions: ["type 2 diabetes"], effects: ["diarrhea", "nausea", "vomiting", "stomach gas", "headache"] });
});
