// What /api/ask tells the phone while it works on an answer: one JSON object a line.
// Only sent when there is something to tell; otherwise the answer is a plain one.

import { z } from "zod";
import { errorCode } from "@/lib/errors";

const progressSchema = z.enum(["looking_up", "checking"]);
const resultSchema = z.object({ status: z.number().int(), body: z.json() });
const eventSchema = z.union([resultSchema, z.object({ progress: progressSchema })]);

/** "looking_up" only while a lookup is running. */
export type AskProgress = z.infer<typeof progressSchema>;
/** What a plain response would have been. */
type AskResult = { status: number; body: unknown };
/** Progress, or last of all the result. */
export type AskEvent = { progress: AskProgress } | AskResult;

export const ASK_STREAM_TYPE = "application/x-ndjson";

/** Safari holds back a stream until it has 1,024 bytes. Spaces around JSON mean nothing. */
const LEAST_CHARACTERS = 1_100;

const encoder = new TextEncoder();
const lineOf = (event: AskEvent) => encoder.encode(`${JSON.stringify(event).padEnd(LEAST_CHARACTERS)}\n`);

/**
 * The plain response, if it comes before any progress. If not, a stream that starts
 * at the first progress. The work goes on when the phone stops listening.
 */
export async function respondWithProgress(
  work: (onProgress: (progress: AskProgress) => void) => Promise<Response>,
): Promise<Response> {
  let isOpen = true;
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(started) { controller = started; },
    cancel() { isOpen = false; },
  });
  const send = (event: AskEvent) => { if (isOpen) controller?.enqueue(lineOf(event)); };

  let begin = () => {};
  const begun = new Promise<null>((resolve) => { begin = () => resolve(null); });
  const answered = work((progress) => {
    send({ progress });
    begin();
  });

  const plain = await Promise.race([begun, answered]);
  if (plain) return plain;

  const finish = async () => {
    const response = await answered;
    send({ status: response.status, body: await response.json() });
  };
  // Without a last line the phone knows that something went wrong.
  void finish().catch((error: unknown) => console.error(`ask: stream failed (${errorCode(error)})`)).finally(() => {
    if (isOpen) controller?.close();
    isOpen = false;
  });
  return new Response(stream, {
    headers: { "Content-Type": ASK_STREAM_TYPE, "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" },
  });
}

/** One line of the stream, or null when it is not what the server sends. */
function eventIn(line: string): AskEvent | null {
  try {
    const event = eventSchema.safeParse(JSON.parse(line));
    return event.success ? event.data : null;
  } catch {
    return null;
  }
}

/** Reads such a stream: tells of each step, and gives the result, or null if it ends or makes no sense before that. */
export async function readProgress(
  body: ReadableStream<Uint8Array>,
  onProgress: (progress: AskProgress) => void,
): Promise<AskResult | null> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let waiting = "";
  while (true) {
    const { done, value } = await reader.read();
    const lines = (waiting + decoder.decode(value, { stream: !done })).split("\n");
    waiting = lines.pop() ?? "";
    for (const line of lines.filter((written) => written.trim())) {
      const event = eventIn(line);
      if (!event) {
        await reader.cancel();
        return null;
      }
      if ("status" in event) return event;
      onProgress(event.progress);
    }
    if (done) return null;
  }
}
