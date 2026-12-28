import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getCare } from "@/app/api/care/route";
import { POST as postReading } from "@/app/api/care/readings/route";
import { resetFakeToolStore } from "@/lib/tools/store";

const getSessionUser = vi.fn();

vi.mock("@/lib/auth/session", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/session")>("@/lib/auth/session");
  return {
    ...actual,
    getSessionUser: (...args: unknown[]) => getSessionUser(...args),
  };
});

describe("Care Hub API", () => {
  beforeEach(() => {
    process.env.NUSKHA_FAKES = "1";
    resetFakeToolStore();
    getSessionUser.mockReset();
  });

  it("rejects unauthenticated requests", async () => {
    getSessionUser.mockResolvedValue(null);
    const res = await getCare(new Request("http://localhost/api/care"));
    expect(res.status).toBe(401);

    const postRes = await postReading(
      new Request("http://localhost/api/care/readings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "bp", value: "120/80" }),
      }),
    );
    expect(postRes.status).toBe(401);
  });

  it("validates readings, stores them, and exposes them in GET /api/care", async () => {
    getSessionUser.mockResolvedValue({ id: "user-1", email: "user@example.com" });

    const bad = await postReading(
      new Request("http://localhost/api/care/readings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "bp", value: "not-a-bp" }),
      }),
    );
    expect(bad.status).toBe(400);

    const created = await postReading(
      new Request("http://localhost/api/care/readings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "bp", value: "120 / 80" }),
      }),
    );
    expect(created.status).toBe(201);
    const createdJson = await created.json();
    expect(createdJson.reading.value).toBe("120/80");

    const overviewRes = await getCare(new Request("http://localhost/api/care"));
    expect(overviewRes.status).toBe(200);
    const overview = await overviewRes.json();
    expect(overview.readings).toHaveLength(1);
    expect(overview.readings[0]).toMatchObject({ kind: "bp", value: "120/80" });
    expect(overview.calls).toEqual([]);
    expect(overview.reminderTimes).toEqual([]);
  });
});
