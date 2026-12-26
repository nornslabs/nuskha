import { createHash } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { POST as ask } from "@/app/api/ask/route";
import { POST as scan } from "@/app/api/scan/route";
import { fakes } from "@/lib/fakes";

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: "00000000-0000-4000-8000-000000000001", email: "test@example.test" } },
        error: null,
      }),
    },
  }),
}));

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

// A home connection is usually handed a whole /64, so it can change address at will.
test.each([
  ["written in full", "2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:0DB8:0001:0002::1"],
  ["compressed", "2001:db8::1", "2001:db8:0:0:ffff::2"],
])("counts IPv6 addresses in one /64 as one visitor, %s", async (_form, first, second) => {
  await scanTimes(SCAN_LIMIT, first);

  expect((await scanFrom(second)).status).toBe(429);
});

test.each([
  ["neighbouring /64s", "2001:db8:1:2::1", "2001:db8:1:3::1"],
  ["IPv4 addresses written as IPv6", "::ffff:203.0.113.7", "::ffff:198.51.100.2"],
])("counts %s separately", async (_case, first, second) => {
  await scanTimes(SCAN_LIMIT, first);

  expect((await scanFrom(second)).status).not.toBe(429);
});

// The key is what gets stored, so it is read off the request to the database.
async function storedKey(serverSecret: string) {
  const keys: string[] = [];
  vi.stubEnv("NUSKHA_FAKES", "");
  vi.stubEnv("SUPABASE_URL", "https://project.supabase.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", serverSecret);
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    keys.push((await new Request(input, init).json()).p_key);
    return Response.json(0);
  });
  await scanFrom("203.0.113.7");
  return keys[0];
}

test("stores an address only as a hash keyed by the server's secret", async () => {
  const key = await storedKey("first-secret");

  expect(key).toMatch(/^visitor:scan:[0-9a-f]{64}$/);
  // Anyone could compute a plain hash of every IPv4 address and look it up.
  expect(key).not.toContain(createHash("sha256").update("203.0.113.7").digest("hex"));
  expect(await storedKey("first-secret")).toBe(key);
  expect(await storedKey("second-secret")).not.toBe(key);
});
