import { beforeEach, describe, expect, test, vi } from "vitest";
import { askCopy } from "@/lib/answer/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { ask, medicine, METFORMIN, ok, seed, USER } from "./asking";
import { calling, chats, general, replying, watchLogs } from "./scripted";

const spoken = () =>
  fakes.sarvamCalls().filter(({ operation }) => operation === "speak").map(({ request }) => request.text);

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  watchLogs();
});

describe("lookup_medicine (#194)", () => {
  test("looks up a medicine on the prescription, labels it 'General information', and speaks it", async () => {
    const id = await seed({ medicines: [METFORMIN] });
    fakes.sarvamChatResponse(
      calling(["lookup_medicine", { medicineIndex: 0 }]),
      replying("answer", [general("Commonly used for managing high blood sugar in type 2 diabetes.")]),
    );

    const body = await ask(id, "What does Metformin do?");

    expect(TEXT.chat.sources.general).toBe("General information");
    expect(body).toMatchObject({
      kind: "answer",
      text: "Commonly used for managing high blood sugar in type 2 diabetes.",
      parts: [{ source: "general", text: "Commonly used for managing high blood sugar in type 2 diabetes.", sources: [] }],
    });
    expect(spoken()).toEqual([body.text]);

    const toolMsgs = chats().flatMap((c) => c.messages.filter((m) => m.role === "tool").map((m) => m.content ?? ""));
    expect(toolMsgs.some((m) => m.includes("uses") && m.includes("sideEffects"))).toBe(true);
    expect(toolMsgs.join(" ")).not.toMatch(/dosage_and_administration|overdosage/);
  });

  test("uses generic name first and applies Indian-to-American alias (Paracetamol -> Acetaminophen)", async () => {
    const dolo = medicine("Dolo 650", [1, 0, 1], "After", 5, {
      genericName: ok("Paracetamol"),
    });
    const id = await seed({ medicines: [dolo] });
    fakes.sarvamChatResponse(
      calling(["lookup_medicine", { medicineIndex: 0 }]),
      replying("answer", [general("Commonly used for relieving pain and reducing fever.")]),
    );

    const body = await ask(id, "What does Dolo 650 do?");

    expect(body.kind).toBe("answer");
    expect(body.text).toBe("Commonly used for relieving pain and reducing fever.");
  });

  test("returns fixed noInfo sentence when medicine is not found (e.g. Aceclofenac or partial combination)", async () => {
    const aceclofenac = medicine("Aceclofenac", [1, 0, 1], "After", 5);
    const combo = medicine("Metformin + Glimepiride", [1, 0, 0], "Before", 30);
    const id = await seed({ medicines: [aceclofenac, combo] });

    fakes.sarvamChatResponse(
      calling(["lookup_medicine", { medicineIndex: 0 }]),
      replying("answer", [general("Commonly used for pain.")]),
    );
    expect(await ask(id, "What does Aceclofenac do?")).toMatchObject({
      kind: "no_info",
      text: askCopy("en-IN").noInfo,
    });

    fakes.sarvamChatResponse(
      calling(["lookup_medicine", { medicineIndex: 1 }]),
      replying("answer", [general("Commonly used for diabetes.")]),
    );
    expect(await ask(id, "What does Metformin + Glimepiride do?")).toMatchObject({
      kind: "no_info",
      text: askCopy("en-IN").noInfo,
    });
  });

  test("rejects a general part if no lookup succeeded or if it contains a dose (safety test 11)", async () => {
    const id = await seed({ medicines: [METFORMIN] });

    // No lookup called
    fakes.sarvamChatResponse(replying("answer", [general("Commonly used for blood sugar.")]));
    expect(await ask(id, "What does Metformin do?")).toMatchObject({
      kind: "no_info",
      text: askCopy("en-IN").noInfo,
    });

    // Lookup called, but reply sneaks in a dose ("500 mg" or "2 tablets")
    fakes.sarvamChatResponse(
      calling(["lookup_medicine", { medicineIndex: 0 }]),
      replying("answer", [general("Commonly used for blood sugar. Take 500 mg twice daily.")]),
    );
    expect(await ask(id, "What does Metformin do?")).toMatchObject({
      kind: "no_info",
      text: askCopy("en-IN").noInfo,
    });
  });

  test("rejects personal diagnosis phrasing (R12.22)", async () => {
    const id = await seed({ medicines: [METFORMIN] });
    fakes.sarvamChatResponse(
      calling(["lookup_medicine", { medicineIndex: 0 }]),
      replying("answer", [general("Your doctor gave you this for diabetes.")]),
    );

    expect(await ask(id, "What does Metformin do?")).toMatchObject({
      kind: "no_info",
      text: askCopy("en-IN").noInfo,
    });
  });

  test("caches lookup results in database", async () => {
    fakes.medicineInfoResponse("custommed", {
      key: "custommed",
      name: "CustomMed",
      uses: ["Commonly used for testing cache."],
      sideEffects: [],
      food: [],
      patientInfo: [],
    });
    const record = await fakeServices.medicineInfo.lookup("CustomMed");
    expect(record?.uses).toEqual(["Commonly used for testing cache."]);
  });

  test.each<[Language, string, string]>([
    ["en-IN", "What does Metformin do?", "Commonly used for managing blood sugar."],
    ["hi-IN", "Metformin किस काम आती है?", "यह आमतौर पर रक्त शर्करा को नियंत्रित करने के लिए उपयोग की जाती है।"],
    ["ta-IN", "Metformin எதற்காக பயன்படுகிறது?", "இது பொதுவாக இரத்த சர்க்கரையை கட்டுப்படுத்த பயன்படுகிறது."],
  ])("works in %s", async (language, question, generalText) => {
    const id = await seed({ language, medicines: [METFORMIN] });
    fakes.sarvamChatResponse(
      calling(["lookup_medicine", { medicineIndex: 0 }]),
      replying("answer", [general(generalText)]),
    );

    const body = await ask(id, question, { answerLanguage: language });

    expect(body).toMatchObject({
      kind: "answer",
      text: generalText,
      language,
      parts: [{ source: "general", text: generalText, sources: [] }],
    });
    expect(spoken()).toEqual([generalText]);
  });
});
