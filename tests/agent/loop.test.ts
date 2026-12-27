import { SarvamAIError } from "sarvamai";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { runAgent } from "@/lib/agent/loop";
import type { AgentTool } from "@/lib/agent/tools";
import { fakes } from "@/lib/fakes";
import { calling, chats, fromPaper, replying, saying, slowModel, watchLogs } from "./scripted";

const MESSAGES = [{ role: "user" as const, content: "When do I take Metformin?" }];
const REPLY = { action: "answer", parts: [fromPaper("After food.", 0)] };
const reply = replying("answer", REPLY.parts);
const look = (name = "Metformin") => calling(["look", { name }]);

/** Stands in for the tools of later issues. */
let run: ReturnType<typeof vi.fn<(input: { name: string }) => Promise<unknown>>>;
let tools: AgentTool[];
let logs: () => string;

const start = () => runAgent({ messages: MESSAGES, tools });
const offered = () => chats().map((request) => request.tools?.map((tool) => tool.function.name));

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
  logs = watchLogs();
  run = vi.fn(async () => ({ found: "secret result" }));
  tools = [{ name: "look", description: "Looks.", input: z.strictObject({ name: z.string() }), run }];
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the agent loop", () => {
  test("asks the measured model, with its settings, and ends when it replies", async () => {
    fakes.sarvamChatResponse(reply);

    expect(await start()).toEqual(REPLY);

    expect(chats()).toHaveLength(1);
    expect(chats()[0]).toMatchObject({
      model: "sarvam-105b", reasoning_effort: "low", tool_choice: "auto", max_tokens: 4096, messages: MESSAGES,
    });
    expect(offered()).toEqual([["look", "reply"]]);
  });

  test("gives a tool's result back to the model", async () => {
    fakes.sarvamChatResponse(look(), reply);

    expect(await start()).toEqual(REPLY);

    expect(run.mock.calls).toEqual([[{ name: "Metformin" }]]);
    expect(chats()[1].messages.slice(1)).toMatchObject([
      { role: "assistant", tool_calls: [{ id: "call-0" }] },
      { role: "tool", tool_call_id: "call-0", content: '{"found":"secret result"}' },
    ]);
  });

  test("runs one tool at a time: only the first of several called at once", async () => {
    fakes.sarvamChatResponse(calling(["look", { name: "first" }], ["look", { name: "second" }]), reply);

    expect(await start()).toEqual(REPLY);

    expect(run.mock.calls).toEqual([[{ name: "first" }]]);
    expect(chats()[1].messages[1].tool_calls).toHaveLength(1);
  });

  test("makes at most 4 tool calls, the last of which can only be the reply", async () => {
    fakes.sarvamChatResponse(look(), look(), look(), reply);

    expect(await start()).toEqual(REPLY);

    expect(offered()).toEqual([["look", "reply"], ["look", "reply"], ["look", "reply"], ["reply"]]);
  });

  test("runs no fourth tool when the model asks for one instead of replying", async () => {
    fakes.sarvamChatResponse(look(), look(), look(), look(), reply);

    expect(await start()).toBeNull();

    expect(run).toHaveBeenCalledTimes(3);
    expect(chats()).toHaveLength(4);
  });

  const BAD: [string, unknown][] = [
    ["an unknown tool", calling(["browse", {}])],
    ["input of the wrong shape", calling(["look", { medicine: 5 }])],
    ["input that is not JSON", calling(["look", "{name:"])],
    ["a part whose source is off_topic", replying("answer", [{ ...fromPaper("x", 0), source: "off_topic" }])],
    ["an answer with no parts", replying("answer", [])],
    ["plain text and no call", saying("Take it after food.")],
    ["nothing, its tokens spent on reasoning", saying(null, "length")],
  ];

  test.each(BAD)("tells the model once about %s, and takes a good reply after it", async (_case, bad) => {
    fakes.sarvamChatResponse(bad, reply);

    expect(await start()).toEqual(REPLY);

    expect(run).not.toHaveBeenCalled();
    expect(chats()).toHaveLength(2);
    expect(JSON.stringify(chats()[1].messages.at(-1))).toMatch(/error|reply/i);
  });

  test.each(BAD)("ends at a second mistake after %s", async (_case, bad) => {
    fakes.sarvamChatResponse(bad, look(), calling(["browse", {}]), reply);

    expect(await start()).toBeNull();

    expect(chats()).toHaveLength(3);
  });

  test("sends back only valid JSON after a call that was not", async () => {
    fakes.sarvamChatResponse(calling(["look", "{name:"]), reply);

    await start();

    const [call] = chats()[1].messages[1].tool_calls as unknown as { function: { arguments: string } }[];
    expect(() => JSON.parse(call.function.arguments)).not.toThrow();
  });

  test("ends when a tool fails", async () => {
    run.mockRejectedValue(new Error("secret failure"));
    fakes.sarvamChatResponse(look(), reply);

    expect(await start()).toBeNull();
    expect(logs()).not.toContain("secret");
  });

  test("ends when the model refuses the request", async () => {
    fakes.sarvamFail("chat", new SarvamAIError({ statusCode: 400 }));

    expect(await start()).toBeNull();
  });
});

describe("the 12 seconds", () => {
  const settled = async (pending: Promise<unknown>) => {
    let done = false;
    void pending.finally(() => { done = true; });
    await vi.advanceTimersByTimeAsync(11_999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  test("cover every model call together, and nothing goes on after them", async () => {
    slowModel(5_000);
    fakes.sarvamChatResponse(look(), look(), look(), reply);

    const pending = start();
    await settled(pending);
    expect(await pending).toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);

    // The third reply came at 15 seconds: its tool was not run and no other was asked for.
    expect(run).toHaveBeenCalledTimes(2);
    expect(chats()).toHaveLength(3);
  });

  test("give each model call only the time that is left", async () => {
    const chat = slowModel(5_000);
    fakes.sarvamChatResponse(look(), reply);

    const pending = start();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await pending).toEqual(REPLY);
    expect(chat.mock.calls.map(([, options]) => options.timeoutInSeconds)).toEqual([12, 7]);
  });

  test("cover the retries after a server error, and start none that cannot finish", async () => {
    const down = () => new SarvamAIError({ statusCode: 503 });
    fakes.sarvamFail("chat", down(), down(), down());

    const pending = start();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await pending).toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);

    // Tried at 0, 2 and 8 seconds.
    expect(chats()).toHaveLength(3);
  });

  test("do not start a retry after the time is up", async () => {
    const chat = slowModel(0).mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 7_000));
      throw new SarvamAIError({ statusCode: 503 });
    });

    const pending = start();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(await pending).toBeNull();
    // At 0 and 9 seconds. The next would be at 22.
    expect(chat).toHaveBeenCalledTimes(2);
  });

  test("cover the time taken to collect the context", async () => {
    const pending = runAgent({ messages: new Promise(() => {}), tools });
    await settled(pending);

    expect(await pending).toBeNull();
    expect(chats()).toHaveLength(0);
  });
});

test("logs hold tool names, counts and times, never what was said", async () => {
  fakes.sarvamChatResponse(calling(["Metformin 500", { name: "private" }]), look("private"), reply);

  await start();

  expect(logs()).toMatch(/agent: replied tools=unknown,look,reply calls=3 in \d+ms/);
  expect(logs()).not.toMatch(/Metformin|private|secret|food/);
});
