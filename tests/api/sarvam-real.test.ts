import { beforeEach, expect, test, vi } from "vitest";
import {
  explain,
  jobResults,
  jobStatus,
  listen,
  speak,
  startGate,
  startRead,
} from "@/lib/sarvam/calls";

// The real adapter and SDK, with only the network replaced.

const PHOTO = { data: new Uint8Array([1]), filename: "p.jpg", contentType: "image/jpeg" };

let requests: Request[] = [];
let respond: (request: Request) => Response;

beforeEach(() => {
  requests = [];
  respond = () => Response.json({});
  vi.stubEnv("NUSKHA_FAKES", "");
  vi.stubEnv("SARVAM_API_KEY", "sk-test");
  vi.stubEnv("SUPABASE_URL", "https://project.supabase.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_test");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(request.clone());
    // The rate limiter lives in the database: always give it a free slot.
    if (request.url.includes("/rpc/take_rate_limit")) return Response.json(0);
    return respond(request);
  });
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const sarvamRequests = () => requests.filter((request) => request.url.includes("sarvam.ai"));
const paths = () => sarvamRequests().map((request) => new URL(request.url).pathname);

test("puts the model on the wire", async () => {
  await startRead({ file: [PHOTO], schema: "{}" });
  await explain({ messages: [{ role: "user", content: "hello" }] });
  await speak({ text: "Hello", language_code: "en-IN" });
  await listen({ file: PHOTO });

  const [read, chat, tts, stt] = sarvamRequests();
  expect((await read.formData()).get("model")).toBe("sarvam-vision-v1");
  expect(await chat.json()).toMatchObject({ model: "sarvam-105b" });
  expect(await tts.json()).toMatchObject({ model: "bulbul:v4-flash" });
  expect((await stt.formData()).get("model")).toBe("saaras:v4");
});

test("sends the gate and follows a job", async () => {
  await startGate({ file: [PHOTO], request: {} });
  await jobStatus("job-1");
  await jobResults("job-1");

  expect(paths()).toEqual([
    "/doc-ai/v1/job/classify",
    "/doc-ai/v1/job/job-1/status",
    "/doc-ai/v1/job/job-1/results",
  ]);
  const gate = sarvamRequests()[0];
  expect(gate.headers.get("Idempotency-Key")).toBeTruthy();
  expect((await gate.formData()).has("model")).toBe(false);
});

test("takes a slot in the shared limiter before a read", async () => {
  await startRead({ file: [PHOTO], schema: "{}" });

  expect(new URL(requests[0].url).pathname).toBe("/rest/v1/rpc/take_rate_limit");
  expect(await requests[0].json()).toEqual({
    p_key: "sarvam:read",
    p_limit: 30,
    p_window_seconds: 60,
  });
});

test("leaves retrying to us, and reports Sarvam's error code", async () => {
  respond = () =>
    Response.json({ error: { code: "invalid_request_error", message: "hello" } }, { status: 429 });

  await expect(explain({ messages: [{ role: "user", content: "hello" }] })).rejects.toMatchObject({
    status: 429,
    code: "invalid_request_error",
  });
  expect(sarvamRequests()).toHaveLength(1);
});
