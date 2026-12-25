import "server-only";
import { errorCode } from "@/lib/errors";
import { takeInstanceRateLimit } from "@/lib/instance-limit";
import { getServices } from "@/lib/services";
import type { RateLimit } from "@/lib/services/types";
import { TEXT } from "@/lib/text";
import { hmacVisitorNetwork } from "@/lib/visitor-key";

/** R1.12: what one visitor may do in any window. */
const LIMITS = {
  scan: { limit: 10, windowSeconds: 60 },
  ask: { limit: 10, windowSeconds: 60 },
  // Room for one prescription's photo and clips, replayed a few times.
  files: { limit: 60, windowSeconds: 60 },
  // A check reads from Blob, whose free plan allows 10,000 reads a month.
  health: { limit: 30, windowSeconds: 3_600 },
} as const;

type Action = keyof typeof LIMITS;

// Vercel sets both headers itself, so a visitor cannot choose their own.
function visitorAddress(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0].trim();
  return headers.get("x-real-ip") || forwarded || "unknown";
}

function visitorLimit(headers: Pick<Headers, "get">, action: Action): RateLimit {
  const key = `visitor:${action}:${hmacVisitorNetwork(visitorAddress(headers))}`;
  return { key, ...LIMITS[action] };
}

/** Counted in the database, so the limit holds across server instances. */
const takeSharedSlot = (limit: RateLimit) => getServices().database.takeRateLimit(limit);

function tooManyRequests(retryAfterMs: number): Response {
  return Response.json(
    { error: "rate_limited", message: TEXT.errors.tooManyRequests },
    { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1_000)) } },
  );
}

const logUnavailable = (error: unknown) =>
  console.error(`visitor limit: unavailable (${errorCode(error)})`);

/**
 * The response that turns this request away, or null to carry on. If the limit
 * cannot be checked the request is refused, so that cost cannot run away.
 */
export async function refuseVisitor(request: Request, action: Action): Promise<Response | null> {
  try {
    const slot = await takeSharedSlot(visitorLimit(request.headers, action));
    return slot.allowed ? null : tooManyRequests(slot.retryAfterMs);
  } catch (error) {
    logUnavailable(error);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}

/**
 * As `refuseVisitor`, for the health check, which must still run when the shared
 * limit cannot be checked: it is how an operator learns that the database is
 * down. Each instance then keeps its own count.
 */
export async function refuseHealthCheck(headers: Pick<Headers, "get">): Promise<Response | null> {
  const limit = visitorLimit(headers, "health");
  const slot = await takeSharedSlot(limit).catch((error: unknown) => {
    logUnavailable(error);
    return takeInstanceRateLimit(limit);
  });
  return slot.allowed ? null : tooManyRequests(slot.retryAfterMs);
}
