import { beforeEach, expect, test, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { fakes } from "@/lib/fakes";

const SECRET_DETAIL = "403 from https://db.internal with key sk_live_123";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test("reports all three services as reachable", async () => {
  const response = await GET();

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

    const response = await GET();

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

  const response = await GET();

  expect(await response.text()).not.toContain("sk_live_123");
  expect(log).toHaveBeenCalledOnce();
  expect(log.mock.calls.flat().join(" ")).not.toContain("sk_live_123");
});

test("gives up on a service that never answers", async () => {
  vi.useFakeTimers();
  fakes.hang("sarvam");

  const pending = GET();
  await vi.advanceTimersByTimeAsync(6_000);
  const response = await pending;

  expect(await response.json()).toMatchObject({ sarvam: "unreachable" });
  vi.useRealTimers();
});
