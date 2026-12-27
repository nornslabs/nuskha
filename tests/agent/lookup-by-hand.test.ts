/** Information written into the table by hand, for Indian brands that no American label covers. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeServices, fakes } from "@/lib/fakes";
import { lookupCopy } from "@/lib/medicine-info/copy";
import type { MedicineInfoRecord } from "@/lib/services/types";
import { absent, ask, medicine, METFORMIN, ok, seed, USER } from "./asking";
import { general, generalAbout, lookingUp, METFORMIN_LABEL, picking, replying, watchLogs } from "./scripted";

const COPY = lookupCopy("en-IN");
const NO_INFO = "I don't have reliable information about this medicine. Please consult your pharmacist.";
const DAY_MS = 24 * 60 * 60 * 1_000;
const ASCORIL = medicine("Ascoril", [1, 0, 1], "After", 5, { genericName: absent });
const ASCORIL_ROW: MedicineInfoRecord = {
  name: "ascoril",
  labelId: null,
  uses: [
    "Relief of cough (productive/chesty cough) associated with mucus",
    "Relieves minor throat irritation and provides a cooling sensation",
  ],
  sideEffects: [
    "Nausea, vomiting, diarrhea, stomach pain, indigestion, bloating",
    "Headache, dizziness, drowsiness, weakness, anxiety, nervousness",
  ],
  fetchedAt: new Date().toISOString(),
};
const USES = COPY.uses("Ascoril", "cough");
const EFFECTS = COPY.sideEffects("Ascoril", "nausea, vomiting, diarrhea, stomach pain, indigestion, headache");

let logs: () => string;
beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  logs = watchLogs();
});

const keep = (changes: Partial<MedicineInfoRecord> = {}) =>
  fakeServices.database.saveMedicineInfo({ ...ASCORIL_ROW, ...changes });
async function answerTo(question: string, written = ASCORIL) {
  const id = await seed({ medicines: [written] });
  fakes.sarvamChatResponse(lookingUp(0), replying("answer", [generalAbout(0)]));
  return ask(id, question);
}

describe("a row written by hand", () => {
  test.each(["what is ascoril 100?", "What is Ascoril medicine?"])("answers %s", async (question) => {
    await keep();

    expect(await answerTo(question)).toMatchObject({ kind: "answer", text: `${USES} ${EFFECTS} ${COPY.disclaimerByHand}` });
    expect(fakes.medicineLabelRequests()).toEqual([]);
  });

  test("answers when the paper also gives what is in the brand", async () => {
    await keep({ name: "ambroxol + guaifenesin" });
    const written = { ...ASCORIL, genericName: ok("Ambroxol + Guaifenesin") };

    expect((await answerTo("What is Ascoril used for?", written)).text).toBe(`${USES} ${COPY.disclaimerByHand}`);
  });

  test("can hold the plain names alone", async () => {
    await keep({ uses: ["cough", "asthma"] });

    expect((await answerTo("What is Ascoril used for?")).text)
      .toBe(`${COPY.uses("Ascoril", "cough, asthma")} ${COPY.disclaimerByHand}`);
  });

  test("does not expire, and is not replaced by finding no label", async () => {
    const old = { ...ASCORIL_ROW, fetchedAt: new Date(Date.now() - 90 * DAY_MS).toISOString() };
    await keep(old);

    expect((await answerTo("What is Ascoril used for?")).kind).toBe("answer");
    expect(await fakeServices.database.findMedicineInfo("ascoril")).toEqual(old);
  });

  test("adds no words of its own to what is said, and the log tells why nothing was", async () => {
    await keep({ uses: ["Take 10 ml for a miracle cure", "Not for the treatment of asthma"], sideEffects: [] });

    expect(await answerTo("What is Ascoril used for?")).toMatchObject({ kind: "no_info", text: NO_INFO });
    expect(logs()).toContain("medicine-info: a row written by hand holds no listed phrase");
    expect(logs()).not.toMatch(/ascoril/i);
  });

  test("beside a labelled medicine, not all of it is said to be from labels", async () => {
    await keep();
    fakes.medicineLabels(METFORMIN_LABEL);
    const id = await seed({ medicines: [ASCORIL, METFORMIN] });
    fakes.sarvamChatResponse(
      lookingUp(0, 1), picking(["type 2 diabetes mellitus"], ["diarrhea"]), replying("answer", [general()]));

    const { text } = await ask(id, "What are they used for?");

    expect(text).toBe(`${USES} ${COPY.uses("Metformin", "type 2 diabetes")} ${COPY.disclaimerByHand}`);
  });
});

test("an empty row still means that there is no label", async () => {
  await keep({ uses: [], sideEffects: [] });

  expect(await answerTo("What is Ascoril used for?")).toMatchObject({ kind: "no_info", text: NO_INFO });
});
