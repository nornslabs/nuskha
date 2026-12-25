import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getGoogleSync, POST as postGoogleSync } from "@/app/api/calendar/google/sync/route";
import { hashSecret } from "@/lib/access";
import {
  buildGoogleCalendarTemplateUrl,
  encryptGoogleToken,
  GOOGLE_CALENDAR_COOKIE,
} from "@/lib/calendar/google";
import { fakeServices, fakes } from "@/lib/fakes";
import type { DoseSlot } from "@/lib/schedule/timeline";
import { aMedicine, aPrescription } from "../contract/records";

describe("Google Calendar integration (#112)", () => {
  const secret = "gcal-secret-1";
  const scanId = "scan-gcal-1";

  beforeEach(async () => {
    vi.stubEnv("NUSKHA_FAKES", "1");
    fakes.reset();
    await fakeServices.database.savePrescription({
      ...aPrescription({ id: scanId, secretHash: hashSecret(secret), language: "en-IN" }),
      medicines: [
        {
          ...aMedicine("Telma 40"),
          strength: { value: "40 mg", state: "ok" },
          frequency: { value: "0-0-1", state: "ok" },
          boxes: { value: [0, 0, 1], state: "ok" },
          foodTiming: { value: "After food", state: "ok" },
          days: { value: 30, state: "ok" },
        },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("builds a 1-tap Google Calendar template URL with title, food note, and RRULE", () => {
    const slot: DoseSlot = {
      time24: "20:30",
      timeLabel: "8:30 pm",
      period: "night",
      items: [{ medicineName: "Telma 40", strength: "40 mg", foodTiming: "After food", durationDays: 30 }],
    };
    const url = new URL(buildGoogleCalendarTemplateUrl(slot, new Date("2026-12-25T10:00:00")));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("Take Telma 40 (40 mg)");
    expect(url.searchParams.get("details")).toContain("After food");
    expect(url.searchParams.get("recur")).toBe("RRULE:FREQ=DAILY;COUNT=30");
  });

  it("reports oauthConfigured and connected from encrypted cookie", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-123");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret-456");
    const cookie = encryptGoogleToken({ accessToken: "ya29.test", expiresAt: Date.now() + 60_000 });

    const res = await getGoogleSync(
      new Request("http://localhost/api/calendar/google/sync", {
        headers: { cookie: `${GOOGLE_CALENDAR_COOKIE}=${cookie}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ oauthConfigured: true, connected: true });
  });

  it("syncs recurring daily events to Google Calendar v3 API without persisting OAuth tokens", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ htmlLink: "https://calendar.google.com/event?eid=1" }), { status: 200 }),
    );
    const cookie = encryptGoogleToken({ accessToken: "ya29.mock-token", expiresAt: Date.now() + 60_000 });

    const res = await postGoogleSync(
      new Request("http://localhost/api/calendar/google/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-prescription-secret": secret,
          cookie: `${GOOGLE_CALENDAR_COOKIE}=${cookie}`,
        },
        body: JSON.stringify({ scanId, timeZone: "Asia/Kolkata" }),
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.createdCount).toBe(1);
    expect(body.eventLinks).toEqual(["https://calendar.google.com/event?eid=1"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const stored = await fakeServices.database.findPrescription(scanId);
    expect(JSON.stringify(stored)).not.toContain("ya29.mock-token");
  });
});
