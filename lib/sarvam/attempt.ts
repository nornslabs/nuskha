import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { SarvamAIError, SarvamAITimeoutError } from "sarvamai";
import { getServices } from "@/lib/services";
import type { RateLimit } from "@/lib/services/types";

type SarvamLogContext = { route: string; scanId?: string };
const logContext = new AsyncLocalStorage<SarvamLogContext>();

export function runWithSarvamContext<T>(ctx: SarvamLogContext, fn: () => Promise<T>): Promise<T> {
  return logContext.run(ctx, fn);
}

/** R1.10: the waits before the first and the second retry. */
const RETRY_DELAYS_MS = [2_000, 6_000];

/**
 * A failed Sarvam call. It carries codes and ids only: the SDK's own message and
 * body can echo what was sent, which must never reach a log (P4).
 */
export class SarvamError extends Error {
  readonly status?: number;
  readonly code: string;
  readonly requestId?: string;

  constructor(operation: string, error: unknown) {
    const { statusCode, body, requestId } = error instanceof SarvamAIError ? error : ({} as Partial<SarvamAIError>);
    const code = sarvamErrorCode(error, statusCode, body);
    super(`sarvam ${operation} failed (${code})`);
    this.name = "SarvamError";
    this.status = statusCode;
    this.code = code;
    this.requestId = requestId;
  }
}

/** No slot is free under R1.11, so Sarvam was not called. Try again later. */
export class SarvamBusyError extends Error {
  constructor(
    operation: string,
    readonly retryAfterMs: number,
  ) {
    super(`sarvam ${operation} is at its rate limit`);
    this.name = "SarvamBusyError";
  }
}

async function takeSlot(operation: string, limit: RateLimit) {
  const slot = await getServices().database.takeRateLimit(limit);
  if (slot.allowed) return;
  console.info(`sarvam: ${operation} held back ${slot.retryAfterMs}ms`);
  throw new SarvamBusyError(operation, slot.retryAfterMs);
}

// Speech and chat report `{ error: { code } }`, Document AI reports `{ code }`.
function sarvamErrorCode(error: unknown, status: number | undefined, body: unknown): string {
  const { code, error: nested } = (body ?? {}) as { code?: unknown; error?: { code?: unknown } };
  const reported = nested?.code ?? code;
  if (typeof reported === "string" && /^[\w.-]{1,64}$/.test(reported)) return reported;
  if (status) return String(status);
  return error instanceof Error ? error.name : "unknown";
}

function isBrief(error: unknown): boolean {
  if (error instanceof SarvamAITimeoutError) return true;
  const status = error instanceof SarvamAIError ? error.statusCode : undefined;
  return status !== undefined && (status === 408 || status >= 500);
}

type Ids = { request_id?: string; job_id?: string; id?: string | null };

function logSuccess(operation: string, startedAt: number, result: Ids) {
  const id = result.request_id ?? result.job_id ?? result.id;
  console.info(`sarvam: ${operation} ok in ${Date.now() - startedAt}ms${id ? ` id=${id}` : ""}`);
}

function logFailure(startedAt: number, { message, requestId }: SarvamError) {
  const took = `in ${Date.now() - startedAt}ms${requestId ? ` request=${requestId}` : ""}`;
  console.error(`${message.replace("sarvam ", "sarvam: ")} ${took}`);
}

/**
 * Runs one Sarvam request, retrying server errors and timeouts. With a `limit`,
 * every try takes a slot first. No retry starts at or after `deadline`, a time in
 * milliseconds.
 */
export async function attempt<T extends Ids>(
  operation: string,
  send: () => Promise<T>,
  limit?: RateLimit,
  deadline = Infinity,
): Promise<T> {
  for (let retries = 0; ; retries += 1) {
    if (limit) await takeSlot(operation, limit);
    const startedAt = Date.now();
    try {
      const result = await send();
      const ctx = logContext.getStore();
      if (ctx) {
        console.info(`sarvam: route=${ctx.route} scan=${ctx.scanId ?? "none"} ms=${Date.now() - startedAt}`);
      }
      logSuccess(operation, startedAt, result);
      return result;
    } catch (error) {
      const failure = new SarvamError(operation, error);
      logFailure(startedAt, failure);
      if (retries >= RETRY_DELAYS_MS.length || !isBrief(error)) throw failure;
      if (Date.now() + RETRY_DELAYS_MS[retries] >= deadline) throw failure;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[retries]));
    }
  }
}
