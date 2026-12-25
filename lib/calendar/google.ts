import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { DoseSlot } from "@/lib/schedule/timeline";

export const GOOGLE_CALENDAR_COOKIE = "nuskha_gcal_token";
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";

export type GoogleTokenPayload = {
  accessToken: string;
  expiresAt: number;
};

const PROCESS_KEY = randomBytes(32);

function cookieKey(): Buffer {
  const secret = process.env.PRESCRIPTION_SECRET_PEPPER || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return PROCESS_KEY;
  return createHash("sha256").update(`gcal-cookie:${secret}`).digest();
}

export function encryptGoogleToken(payload: GoogleTokenPayload): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cookieKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptGoogleToken(token: string | undefined): GoogleTokenPayload | null {
  if (!token) return null;
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const body = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", cookieKey(), iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(plain) as GoogleTokenPayload;
    if (!parsed.accessToken || typeof parsed.expiresAt !== "number" || Date.now() >= parsed.expiresAt) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isGoogleCalendarOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function googleRedirectUri(origin: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL?.trim() || origin;
  return `${base.replace(/\/+$/, "")}/api/calendar/google/callback`;
}

export function buildGoogleAuthUrl(input: { origin: string; state: string }): string {
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID ?? "");
  url.searchParams.set("redirect_uri", googleRedirectUri(input.origin));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", CALENDAR_SCOPE);
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", input.state);
  return url.toString();
}

export async function exchangeGoogleCode(input: {
  code: string;
  origin: string;
}): Promise<GoogleTokenPayload> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: input.code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(input.origin),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`google_token_exchange_failed:${res.status}`);
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("google_token_missing");
  return {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
}

function slotStartEnd(slot: DoseSlot, baseDate: Date): { startCompact: string; endCompact: string; startIso: string; endIso: string } {
  const [hour, minute] = slot.time24.split(":").map(Number);
  const start = new Date(baseDate);
  start.setHours(hour, minute, 0, 0);
  const end = new Date(start.getTime() + 15 * 60 * 1000);

  const pad = (n: number) => String(n).padStart(2, "0");
  const compact = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const localIso = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;

  return {
    startCompact: compact(start),
    endCompact: compact(end),
    startIso: localIso(start),
    endIso: localIso(end),
  };
}

function slotSummaryAndDetails(slot: DoseSlot): { title: string; details: string; rrule: string } {
  const names = slot.items.map((item) => (item.strength ? `${item.medicineName} (${item.strength})` : item.medicineName));
  const title = `Take ${names.join(", ")}`;
  const details = slot.items
    .map((item) => {
      const food = item.foodTiming ? ` — ${item.foodTiming}` : "";
      const days = item.durationDays ? ` (${item.durationDays} days)` : "";
      return `${item.medicineName}${food}${days}`;
    })
    .join("\n");
  const maxDays = slot.items.reduce((max, item) => Math.max(max, item.durationDays ?? 0), 0);
  const rrule = maxDays > 0 ? `RRULE:FREQ=DAILY;COUNT=${maxDays}` : "RRULE:FREQ=DAILY";
  return { title, details, rrule };
}

/**
 * 1-tap zero-auth Google Calendar template URL pre-filling dose title, timing,
 * food instructions, and daily recurrence.
 */
export function buildGoogleCalendarTemplateUrl(slot: DoseSlot, baseDate: Date = new Date()): string {
  const { startCompact, endCompact } = slotStartEnd(slot, baseDate);
  const { title, details, rrule } = slotSummaryAndDetails(slot);
  const url = new URL("https://calendar.google.com/calendar/render");
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", title);
  url.searchParams.set("dates", `${startCompact}/${endCompact}`);
  url.searchParams.set("details", details);
  url.searchParams.set("recur", rrule);
  return url.toString();
}

export async function syncDoseTimelineToGoogleCalendar(input: {
  accessToken: string;
  slots: readonly DoseSlot[];
  timeZone?: string;
  baseDate?: Date;
}): Promise<{ createdCount: number; eventLinks: string[] }> {
  const timeZone = input.timeZone || "Asia/Kolkata";
  const baseDate = input.baseDate ?? new Date();
  const eventLinks: string[] = [];

  for (const slot of input.slots) {
    const { startIso, endIso } = slotStartEnd(slot, baseDate);
    const { title, details, rrule } = slotSummaryAndDetails(slot);
    const res = await fetch(GOOGLE_EVENTS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: title,
        description: details,
        start: { dateTime: startIso, timeZone },
        end: { dateTime: endIso, timeZone },
        recurrence: [rrule],
      }),
    });
    if (!res.ok) {
      throw new Error(`google_calendar_sync_failed:${res.status}`);
    }
    const created = (await res.json()) as { htmlLink?: string };
    if (created.htmlLink) eventLinks.push(created.htmlLink);
  }

  return { createdCount: input.slots.length, eventLinks };
}
