import { SarvamAIError, SarvamAITimeoutError } from "sarvamai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakes } from "@/lib/fakes";
import { answer, explain, listen, speak, startGate, startRead } from "@/lib/sarvam/calls";

const PHOTO = { data: new Uint8Array([1]), filename: "p.jpg", contentType: "image/jpeg" };
const MESSAGES = [{ role: "user" as const, content: "Telmisartan 40 mg" }];

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.useFakeTimers();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

const httpError = (statusCode: number) =>
  new SarvamAIError({ statusCode, message: "Telmisartan 40 mg", body: "Telmisartan 40 mg" });
const attempts = () => fakes.sarvamCalls().length;

test("names the model on every call that takes one", async () => {
  await startRead({ file: [PHOTO], schema: "{}" });
  await explain({ messages: MESSAGES });
  await answer({ messages: MESSAGES });
  await speak({ text: "Hello", language_code: "en-IN" });
  await listen({ file: PHOTO });

  expect(fakes.sarvamCalls().map(({ operation, request }) => [operation, request.model])).toEqual([
    ["extract", "sarvam-vision-v1"],
    ["chat", "sarvam-105b"],
    ["chat", "sarvam-105b-conversations"],
    ["speak", "bulbul:v4-flash"],
    ["transcribe", "saaras:v4"],
  ]);
});

test("sends the gate check without a model, because Sarvam offers none", async () => {
  await startGate({ file: [PHOTO], request: {} });

  const [call] = fakes.sarvamCalls();
  expect(call.operation).toBe("classify");
  expect(call.request).not.toHaveProperty("model");
});

test.each([
  ["a server error", httpError(503)],
  ["a timeout", new SarvamAITimeoutError("Timeout exceeded")],
])("retries %s after 2 seconds, then after 6", async (_name, error) => {
  fakes.sarvamFail("chat", error, error);

  const pending = explain({ messages: MESSAGES });

  await vi.advanceTimersByTimeAsync(1_999);
  expect(attempts()).toBe(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(attempts()).toBe(2);
  await vi.advanceTimersByTimeAsync(5_999);
  expect(attempts()).toBe(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(attempts()).toBe(3);
  await expect(pending).resolves.toMatchObject({ id: "fake-chat" });
});

test("gives up after the second retry", async () => {
  fakes.sarvamFail("chat", httpError(500), httpError(502), httpError(503));

  const failed = expect(explain({ messages: MESSAGES })).rejects.toMatchObject({ status: 503 });
  await vi.advanceTimersByTimeAsync(60_000);

  await failed;
  expect(attempts()).toBe(3);
});

test.each([400, 401, 402, 429])("does not retry a %i", async (status) => {
  fakes.sarvamFail("speak", httpError(status));

  await expect(speak({ text: "Hello", language_code: "en-IN" })).rejects.toMatchObject({ status });
  expect(attempts()).toBe(1);
});

test("retries a job under one idempotency key, so it is not created twice", async () => {
  fakes.sarvamFail("extract", httpError(503));

  const pending = startRead({ file: [PHOTO], schema: "{}" });
  await vi.advanceTimersByTimeAsync(2_000);
  await pending;
  await startRead({ file: [PHOTO], schema: "{}" });

  const [first, retry, next] = fakes.sarvamCalls().map(({ request }) => request["Idempotency-Key"]);
  expect(first).toEqual(expect.any(String));
  expect(retry).toBe(first);
  expect(next).not.toBe(first);
});

test("keeps the photo and Sarvam's message out of the logs and the thrown error", async () => {
  fakes.sarvamFail("chat", httpError(400));

  const error = await explain({ messages: MESSAGES }).catch((caught: unknown) => caught);

  const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
  expect(logged).toMatch(/sarvam: explain failed \(400\) in \d+ms/);
  expect(`${logged} ${String(error)} ${JSON.stringify(error)}`).not.toContain("Telmisartan");
});

test("logs the id and timing of a call that worked", async () => {
  await explain({ messages: MESSAGES });

  expect(vi.mocked(console.info).mock.calls).toEqual([
    [expect.stringMatching(/^sarvam: explain ok in \d+ms id=fake-chat$/)],
  ]);
});

const read = () => startRead({ file: [PHOTO], schema: "{}" });
const gate = () => startGate({ file: [PHOTO], request: {} });
const times = (count: number, call: () => Promise<unknown>) =>
  Promise.all(Array.from({ length: count }, call));

test.each([
  ["reads", read, 30],
  ["gate checks", gate, 100],
])("holds %s to the limit in any one minute", async (_name, call, limit) => {
  await call();
  await vi.advanceTimersByTimeAsync(30_000);
  await times(limit - 1, call);

  await expect(call()).rejects.toMatchObject({ name: "SarvamBusyError", retryAfterMs: 30_000 });
  expect(attempts()).toBe(limit);

  // Only the first call has left the window.
  await vi.advanceTimersByTimeAsync(30_000);
  await call();
  await expect(call()).rejects.toMatchObject({ name: "SarvamBusyError" });
  expect(attempts()).toBe(limit + 1);
});

test("counts reads and gate checks apart", async () => {
  await times(30, read);

  await expect(gate()).resolves.toMatchObject({ job_id: "fake-gate-job" });
});

test("counts every retry against the limit", async () => {
  await times(29, read);
  fakes.sarvamFail("extract", httpError(503));

  const refused = expect(read()).rejects.toMatchObject({ name: "SarvamBusyError" });
  await vi.advanceTimersByTimeAsync(2_000);

  await refused;
  expect(attempts()).toBe(30);
});

test("does not call Sarvam when the limit cannot be checked", async () => {
  fakes.fail("database");

  await expect(read()).rejects.toThrow("fake database is down");
  expect(attempts()).toBe(0);
});
