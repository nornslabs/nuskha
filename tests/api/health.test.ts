import { beforeEach, expect, test, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { fakes } from "@/lib/fakes";

const SECRET_DETAIL = "403 from https://db.internal with key sk_live_123";

const get = (ip = "203.0.113.7") =>
  GET(new Request("http://localhost/api/health", { headers: { "x-real-ip": ip } }));

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test("reports all three services as reachable", async () => {
  const response = await get();

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    sarvam: "ok",
    database: "ok",
    storage: "ok",
  });
});

test.each(["sarvam", "database", "storage"] as const)(
  "reports %s as unreachable and the others as reachable",
  async (down) => {
    fakes.fail(down);

    const response = await get();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      sarvam: "ok",
      database: "ok",
      storage: "ok",
      [down]: "unreachable",
    });
  },
);

test("keeps error detail out of both the response and the log", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  fakes.fail("database", new Error(SECRET_DETAIL));

  const response = await get();

  expect(await response.text()).not.toContain("sk_live_123");
  expect(log).toHaveBeenCalled();
  expect(log.mock.calls.flat().join(" ")).not.toContain("sk_live_123");
});

test("gives up on a service that never answers", async () => {
  vi.useFakeTimers();
  fakes.hang("sarvam");

  const pending = get();
  await vi.advanceTimersByTimeAsync(6_000);
  const response = await pending;

  expect(await response.json()).toMatchObject({ sarvam: "unreachable" });
  vi.useRealTimers();
});

// Each check spends Blob quota, so one visitor gets few of them.
test("refuses a visitor who keeps asking, without checking the services", async () => {
  for (let i = 0; i < 30; i += 1) expect((await get()).status).toBe(200);
  fakes.fail("storage");

  const response = await get();

  expect(response.status).toBe(429);
  expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
  expect(await response.json()).toEqual({
    error: "rate_limited",
    message: "You have made too many requests. Please wait a little and try again.",
  });
});

// Without the database there is no shared count, so each instance keeps its own.
test("still limits a visitor when the limit cannot be checked", async () => {
  vi.useFakeTimers();
  fakes.fail("database");
  // 503 is the health report itself: the check ran and found the database down.
  for (let i = 0; i < 30; i += 1) expect((await get("198.51.100.20")).status).toBe(503);

  const response = await get("198.51.100.20");

  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toBe("3600");
  expect((await get("198.51.100.21")).status).toBe(503);
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect((await get("198.51.100.20")).status).toBe(503);
  vi.useRealTimers();
});
