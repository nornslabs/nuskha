import "server-only";
import { randomUUID } from "node:crypto";
import { getServices } from "@/lib/services";
import type { UserPrefs } from "@/lib/services/types";

export const SESSION_COOKIE_NAME = "nuskha_session";
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DEFAULT_USER_PREFS: UserPrefs = {
  language: "en-IN",
  answerMode: "voice",
  speed: "normal",
  textSize: "medium",
};

/** Reads and validates the anonymous httpOnly session UUID from the Cookie header. */
export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName !== SESSION_COOKIE_NAME) continue;
    const value = rest.join("=").trim();
    if (UUID.test(value)) return value;
  }
  return null;
}

function buildSetCookieHeader(sessionId: string, request: Request): string {
  const secure = request.url.startsWith("https://") || request.headers.get("x-forwarded-proto") === "https";
  return [
    `${SESSION_COOKIE_NAME}=${sessionId}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

/**
 * Returns a valid session id backed by the `sessions` table. If the browser
 * has no valid or active session cookie, creates a new random uuid session and
 * returns the `Set-Cookie` header to attach to the response.
 */
export async function ensureSession(request: Request): Promise<{ sessionId: string; setCookie: string | null }> {
  const database = getServices().database;
  const existingId = readSessionCookie(request);
  if (existingId) {
    const existing = await database.findSession(existingId);
    if (existing && Date.parse(existing.expiresAt) > Date.now()) {
      return { sessionId: existing.id, setCookie: null };
    }
  }
  const created = await database.createSession(randomUUID());
  return { sessionId: created.id, setCookie: buildSetCookieHeader(created.id, request) };
}

/** Appends a session cookie header when a new session was issued. */
export function attachSessionCookie(response: Response, setCookie: string | null): Response {
  if (setCookie) response.headers.append("Set-Cookie", setCookie);
  return response;
}
