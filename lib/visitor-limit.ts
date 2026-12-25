import "server-only";
import { hashSecret } from "@/lib/access";
import { errorCode } from "@/lib/errors";
import { getServices } from "@/lib/services";
import { TEXT } from "@/lib/text";

/** R1.12: what one visitor may do in any window. */
const LIMITS = {
  scan: { limit: 10, windowSeconds: 60 },
  ask: { limit: 10, windowSeconds: 60 },
  // Room for one prescription's photo and clips, replayed a few times.
  files: { limit: 60, windowSeconds: 60 },
  // A check reads from Blob, whose free plan allows 10,000 reads a month.
  health: { limit: 10, windowSeconds: 3_600 },
} as const;

type Action = keyof typeof LIMITS;

// Vercel sets both headers itself, so a visitor cannot choose their own.
function visitorAddress(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0].trim();
  return headers.get("x-real-ip") || forwarded || "unknown";
}

/** Counted in the database, so the limit holds across server instances. */
function takeVisitorSlot(headers: Pick<Headers, "get">, action: Action) {
  // Hashed, so that no address is saved (P4).
  const key = `visitor:${action}:${hashSecret(visitorAddress(headers))}`;
  return getServices().database.takeRateLimit({ key, ...LIMITS[action] });
}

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
    const slot = await takeVisitorSlot(request.headers, action);
    return slot.allowed ? null : tooManyRequests(slot.retryAfterMs);
  } catch (error) {
    logUnavailable(error);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}

/**
 * As `refuseVisitor`, for the health check, which is let through when the limit
 * cannot be checked: it is how an operator learns that the database is down.
 */
export async function refuseHealthCheck(headers: Pick<Headers, "get">): Promise<Response | null> {
  try {
    const slot = await takeVisitorSlot(headers, "health");
    return slot.allowed ? null : tooManyRequests(slot.retryAfterMs);
  } catch (error) {
    logUnavailable(error);
    return null;
  }
}
