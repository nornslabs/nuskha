import { beforeEach, describe, expect, test, vi } from "vitest";
import { explainMedicines } from "@/lib/explain/compose";
import { explain } from "@/lib/sarvam/calls";
import type { Language, Medicine } from "@/lib/records";
import { aMedicine } from "./contract/records";

vi.mock("@/lib/sarvam/calls", () => ({ explain: vi.fn() }));

const warm = "Let us begin with Aspirin, in the morning and at night after food, for 30 days.";
const medicine: Medicine = { ...aMedicine("Aspirin"), dose: { value: "1", state: "ok" }, boxes: { value: [1, 0, 1], state: "ok" } };
const reply = (summary: string, sentence: string) => ({
  choices: [{ message: { content: JSON.stringify({ summary, medicines: [{ name: "Aspirin", sentence }] }) } }],
}) as Awaited<ReturnType<typeof explain>>;
const sent = () => JSON.parse(vi.mocked(explain).mock.calls[0][0].messages[1].content as string);

beforeEach(() => vi.mocked(explain).mockReset().mockResolvedValue(reply("Ramesh ji, here is your prescription.", warm)));

// What a model says when it was not told how often.
const untimed = "Let us begin with Aspirin, after food, for 30 days.";

describe("what the model is told", () => {
  test("who the paper is for and what the doctor advised", async () => {
    await explainMedicines([medicine], "en-IN", { patientName: "Ramesh", patientAge: 28, doctorName: null, advice: "Drink plenty of water." });

    expect(sent()).toMatchObject({ patient: { name: "Ramesh", age: 28 }, doctors_advice: "Drink plenty of water." });
  });

  test("plain facts, with no flag it could turn into advice", async () => {
    await explainMedicines([medicine], "en-IN");

    expect(sent().medicines[0]).toMatchObject({ position: "only", take_at: ["morning", "night"] });
    expect(JSON.stringify(sent())).not.toMatch(/whenNeeded|when_needed|1-0-1/);
  });

  test("keeps the warm words and adds what was read but is unsure", async () => {
    const unsure: Medicine = { ...medicine, frequency: { value: "1-0-1", state: "check" }, timesPerDay: { value: 2, state: "check" }, boxes: { value: [1, 0, 1], state: "check" } };

    vi.mocked(explain).mockResolvedValue(reply("Hello.", untimed));

    const [{ sentence }] = (await explainMedicines([unsure], "en-IN")).medicines;

    expect(sentence).toBe(`${untimed} It looks like your paper says: 1-0-1, but I am not certain. Please confirm with your pharmacist.`);
  });
});

describe("how often the model was not told", () => {
  const unsure: Medicine = { ...medicine, frequency: { value: "1-0-1", state: "check" }, timesPerDay: { value: 2, state: "check" }, boxes: { value: [1, 0, 1], state: "check" } };

  test.each<[Language, string]>([
    ["en-IN", "Take Aspirin once a day."],
    ["bn-IN", "আপনি Aspirin প্রতিদিন একবার করে খেতে পারেন।"],
    ["hi-IN", "Aspirin सुबह लें।"],
  ])("is not accepted from it in %s", async (language, invented) => {
    vi.mocked(explain).mockResolvedValue(reply("Hello.", invented));

    const [{ sentence }] = (await explainMedicines([unsure], language)).medicines;

    expect(sentence).not.toContain(invented);
  });
});

describe("what is never accepted from the model", () => {
  test.each([
    ["a leaked field name", "Hello.", "Take Aspirin after food only_when_needed."],
    ["a wrong number of medicines", "Your doctor has prescribed 30 medicines.", warm],
  ])("%s", async (_, summary, sentence) => {
    vi.mocked(explain).mockResolvedValue(reply(summary, sentence));

    const out = await explainMedicines([medicine], "en-IN");

    expect(out.summary).not.toBe(summary === "Hello." ? "" : summary);
    expect(out.medicines[0].sentence).not.toBe(sentence);
  });
});

describe("the facts in the model's sentence", () => {
  const spoken = async (sentence: string) => {
    vi.mocked(explain).mockResolvedValue(reply("Hello.", sentence));
    return (await explainMedicines([medicine], "en-IN")).medicines[0].sentence;
  };

  test("are accepted when complete, and the medicine is named if the model did not", async () => {
    expect(await spoken("Take this in the morning and at night after food, for 30 days.")).toBe(
      "Aspirin: Take this in the morning and at night after food, for 30 days.",
    );
  });

  test.each([
    ["a time of day is missing", "Aspirin in the morning after food, for 30 days."],
    ["a time of day is added", "Aspirin in the morning, at noon and at night after food, for 30 days."],
    ["food timing is lost", "Aspirin in the morning and at night, for 30 days."],
    ["food timing is reversed", "Aspirin in the morning and at night before food, for 30 days."],
    ["the days are missing", "Aspirin in the morning and at night after food."],
  ])("are refused when %s", async (_, sentence) => {
    expect(await spoken(sentence)).not.toBe(sentence);
  });
});
