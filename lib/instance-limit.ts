import "server-only";
import type { RateLimit, RateLimitResult } from "@/lib/services/types";

// Key to the times its slots expire. Each server instance has its own.
const slots = new Map<string, readonly number[]>();

/** Forgets keys with nothing left, so that the map cannot grow for ever. */
function dropExpired(now: number) {
  for (const [key, expiries] of slots) {
    if (expiries.every((expiresAt) => expiresAt <= now)) slots.delete(key);
  }
}

/** As the database's `takeRateLimit`, but counted on this instance only. */
export function takeInstanceRateLimit({ key, limit, windowSeconds }: RateLimit): RateLimitResult {
  const now = Date.now();
  dropExpired(now);
  const held = (slots.get(key) ?? []).filter((expiresAt) => expiresAt > now);
  if (held.length >= limit) return { allowed: false, retryAfterMs: Math.min(...held) - now };
  slots.set(key, [...held, now + windowSeconds * 1_000]);
  return { allowed: true };
}
