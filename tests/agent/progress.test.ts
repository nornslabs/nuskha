/** What /api/ask says while it works, and how the phone reads it. */
import { beforeEach, expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/ask/route";
import { askQuestion } from "@/app/app/_components/ask-api";
import { ASK_STREAM_TYPE, respondWithProgress, type AskProgress } from "@/lib/answer/progress";
import { fakeServices, fakes } from "@/lib/fakes";
import { METFORMIN, SECRET, seed, USER } from "./asking";
import { fromPaper, generalAbout, lookingUp, METFORMIN_LABEL, picking, replying, watchLogs } from "./scripted";

const PURPOSE = "What does Metformin do?";
let ip = 0;
const post = (id: string, question: string, accept?: string) => {
  ip += 1;
  return askRoute(new Request("http://localhost/api/ask", {
    method: "POST",
    headers: {
      "x-real-ip": `198.51.100.${ip}`, "x-prescription-secret": SECRET, "content-type": "application/json", ...(accept ? { accept } : {}),
    },
    body: JSON.stringify({ id, question }),
  }));
};
const looksUp = () =>
  fakes.sarvamChatResponse(lookingUp(0), picking(["type 2 diabetes mellitus"]), replying("answer", [generalAbout(0)]));

/** The source of labels answers only when it is let. */
function heldSource(answer: () => unknown[] = () => [METFORMIN_LABEL]) {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  vi.spyOn(fakeServices.medicineLabels, "find").mockImplementation(async () => {
    await held;
    return answer();
  });
  return () => release();
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  fakes.medicineLabels(METFORMIN_LABEL);
  watchLogs();
});

test("says that it is looking it up while the lookup is still running, and then gives the answer", async () => {
  const release = heldSource();
  looksUp();

  const response = await post(await seed(), PURPOSE, ASK_STREAM_TYPE);
  const reader = response.body!.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);

  expect(response.headers.get("content-type")).toBe(ASK_STREAM_TYPE);
  // Nothing between here and the phone may hold it back.
  expect(response.headers.get("cache-control")).toBe("no-store, no-transform");
  expect(first.length).toBeGreaterThan(1_024);
  expect(JSON.parse(first)).toEqual({ progress: "looking_up" });

  release();
  let rest = "";
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) rest += new TextDecoder().decode(chunk.value);
  const events = rest.trim().split("\n").map((line) => JSON.parse(line));
  expect(events[0]).toEqual({ progress: "checking" });
  expect(events[1]).toMatchObject({ status: 200, body: { kind: "answer", text: expect.stringContaining("commonly used for"), turnId: expect.any(String) } });
  expect(events).toHaveLength(2);
});

test("a question that needs no lookup gets one plain answer", async () => {
  fakes.sarvamChatResponse(replying("answer", [fromPaper("After food.", 0)]));

  const response = await post(await seed(), "When do I take Metformin?", ASK_STREAM_TYPE);

  expect(response.headers.get("content-type")).toContain("application/json");
  expect(await response.json()).toMatchObject({ kind: "answer" });
});

test("a lookup the agent gave up on is no longer called looking it up, and is said to be unavailable", async () => {
  vi.useFakeTimers();
  try {
    const id = await seed();
    heldSource();
    const chat = fakeServices.sarvam.chat;
    vi.spyOn(fakeServices.sarvam, "chat").mockImplementationOnce(async (request, options) => {
      await new Promise((resolve) => setTimeout(resolve, 8_000));
      return chat(request, options);
    });
    fakes.sarvamChatResponse(lookingUp(0));

    const response = post(id, PURPOSE, ASK_STREAM_TYPE);
    await vi.advanceTimersByTimeAsync(20_000);
    const events = (await (await response).text()).trim().split("\n").map((line) => JSON.parse(line));

    expect(events.slice(0, -1)).toEqual([{ progress: "looking_up" }, { progress: "checking" }]);
    expect(events.at(-1)).toMatchObject({ status: 200, body: { kind: "unavailable" } });
  } finally {
    vi.useRealTimers();
  }
});

test("one who did not ask to be told gets a plain answer, lookup or not", async () => {
  looksUp();
  const response = await post(await seed(), PURPOSE);

  expect(response.headers.get("content-type")).toContain("application/json");
  expect(await response.json()).toMatchObject({ kind: "answer" });
});

test("with the agent off, nothing is told even when asked for", async () => {
  vi.stubEnv("NUSKHA_AGENT", "");
  const response = await post(await seed(), PURPOSE, ASK_STREAM_TYPE);

  expect(response.headers.get("content-type")).toContain("application/json");
  expect(await response.json()).toMatchObject({ kind: "refusal" });
  expect(fakes.medicineLabelRequests()).toEqual([]);
});

test("someone who leaves while it looks does not stop the answer from being saved", async () => {
  const release = heldSource();
  const id = await seed();
  looksUp();

  const response = await post(id, PURPOSE, ASK_STREAM_TYPE);
  await response.body!.cancel();
  release();

  await vi.waitFor(async () => expect(await fakeServices.database.listScanTurns(id)).toHaveLength(1));
});

test("a stream that fails after it began is logged, by its code only", async () => {
  const logs = watchLogs();
  const response = await respondWithProgress(async (onProgress) => {
    onProgress("looking_up");
    throw Object.assign(new Error("Metformin for Asha"), { code: "boom" });
  });

  await response.text();

  expect(logs()).toContain("ask: stream failed (boom)");
  expect(logs()).not.toMatch(/Metformin|Asha/);
});

const fromPhone = (id: string, onProgress?: (progress: AskProgress) => void) =>
  askQuestion({ id, secret: SECRET } as never, PURPOSE, { language: "en-IN", medicines: [METFORMIN] }, undefined, onProgress);

test("the phone hears each step, and then has the answer", async () => {
  vi.stubGlobal("fetch", (path: string, init: RequestInit) => askRoute(new Request(new URL(path, "http://localhost"), init)));
  looksUp();
  const steps: AskProgress[] = [];

  const answer = await fromPhone(await seed(), (step) => steps.push(step));

  expect(steps).toEqual(["looking_up", "checking"]);
  expect(answer).toMatchObject({ kind: "answer", text: expect.stringContaining("commonly used for") });
});

const streamed = (...chunks: string[]) => new Response(new ReadableStream({
  start(controller) {
    chunks.forEach((chunk) => controller.enqueue(new TextEncoder().encode(chunk)));
    controller.close();
  },
}), { headers: { "content-type": ASK_STREAM_TYPE } });

test("the phone puts together what arrives in pieces", async () => {
  const written = `${JSON.stringify({ progress: "looking_up" })}\n${JSON.stringify({ status: 200, body: { text: "दस्त" } })}\n`;
  const bytes = new TextEncoder().encode(written);
  vi.stubGlobal("fetch", async () => new Response(new ReadableStream({
    start(controller) {
      for (let at = 0; at < bytes.length; at += 7) controller.enqueue(bytes.slice(at, at + 7));
      controller.close();
    },
  }), { headers: { "content-type": ASK_STREAM_TYPE } }));

  expect(await fromPhone("any", () => {})).toEqual({ text: "दस्त" });
});

test.each([
  ["an error after it began", [`${JSON.stringify({ status: 503, body: { error: "unavailable" } })}\n`], "unavailable"],
  ["a line that is not an event", [`${JSON.stringify({ progress: "looking_up" })}\n`, `${JSON.stringify({ status: "200", body: {} })}\n`], "ask_unavailable"],
  ["a step it does not know", [`${JSON.stringify({ progress: "<b>hacked</b>" })}\n`], "ask_unavailable"],
  ["a line that is not JSON", ["<html>\n"], "ask_unavailable"],
  ["an end before the answer", [`${JSON.stringify({ progress: "looking_up" })}\n`], "ask_unavailable"],
])("%s is an error to the phone", async (_case, chunks, message) => {
  vi.stubGlobal("fetch", async () => streamed(...chunks));

  await expect(fromPhone("any", () => {})).rejects.toThrow(message);
});
