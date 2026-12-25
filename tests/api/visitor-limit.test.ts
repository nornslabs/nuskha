import { beforeEach, expect, test, vi } from "vitest";
import { POST as ask } from "@/app/api/ask/route";
import { POST as scan } from "@/app/api/scan/route";
import { fakes } from "@/lib/fakes";

// Scans one visitor may start in a minute.
const SCAN_LIMIT = 10;

const scanFrom = (ip: string) =>
  scan(new Request("http://localhost/api/scan", { method: "POST", headers: { "x-real-ip": ip } }));

async function scanTimes(count: number, ip: string) {
  const statuses: number[] = [];
  for (let i = 0; i < count; i += 1) statuses.push((await scanFrom(ip)).status);
  return statuses;
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test("refuses a visitor over the limit with a clear message", async () => {
  vi.useFakeTimers();
  expect(await scanTimes(SCAN_LIMIT, "203.0.113.7")).not.toContain(429);

  const response = await scanFrom("203.0.113.7");

  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toBe("60");
  expect(await response.json()).toEqual({
    error: "rate_limited",
    message: "You have made too many requests. Please wait a little and try again.",
  });
  vi.useRealTimers();
});

test("counts each visitor separately", async () => {
  await scanTimes(SCAN_LIMIT + 1, "203.0.113.7");

  expect((await scanFrom("198.51.100.2")).status).not.toBe(429);
});

test("lets the visitor back in once the window has passed", async () => {
  vi.useFakeTimers();
  await scanTimes(SCAN_LIMIT + 1, "203.0.113.7");

  await vi.advanceTimersByTimeAsync(60_000);

  expect((await scanFrom("203.0.113.7")).status).not.toBe(429);
  vi.useRealTimers();
});

test("refuses work when the limit cannot be checked, so cost cannot run away", async () => {
  fakes.fail("database");

  const response = await scanFrom("203.0.113.7");

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "unavailable" });
});

test("limits questions too, apart from scans", async () => {
  const question = () =>
    ask(new Request("http://localhost/api/ask", { method: "POST", headers: { "x-real-ip": "203.0.113.7" } }));
  await scanTimes(SCAN_LIMIT, "203.0.113.7");
  for (let i = 0; i < 10; i += 1) expect((await question()).status).not.toBe(429);

  expect((await question()).status).toBe(429);
});
