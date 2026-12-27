// What /api/ask tells the phone while it works on an answer: one JSON object a line.
// Only sent when there is something to tell; otherwise the answer is a plain one.

/** "looking_up" only while a lookup is running. */
export type AskProgress = "looking_up" | "checking";

/** Progress, or last of all what a plain response would have been. */
export type AskEvent = { progress: AskProgress } | { status: number; body: unknown };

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
  void finish().catch(() => {}).finally(() => {
    if (isOpen) controller?.close();
    isOpen = false;
  });
  return new Response(stream, {
    headers: { "Content-Type": ASK_STREAM_TYPE, "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" },
  });
}

/** Reads such a stream: tells of each step, and gives the last event, or null if there was none. */
export async function readProgress(
  body: ReadableStream<Uint8Array>,
  onProgress: (progress: AskProgress) => void,
): Promise<{ status: number; body: unknown } | null> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let waiting = "";
  while (true) {
    const { done, value } = await reader.read();
    const lines = (waiting + decoder.decode(value, { stream: !done })).split("\n");
    waiting = lines.pop() ?? "";
    for (const line of lines.filter((written) => written.trim())) {
      const event = JSON.parse(line) as AskEvent;
      if ("status" in event) return event;
      onProgress(event.progress);
    }
    if (done) return null;
  }
}
