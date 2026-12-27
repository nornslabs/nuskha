import { beforeEach, expect, test, vi } from "vitest";
import { createOutbox } from "@/lib/saved/outbox";

// Without IndexedDB, as here, the queue lasts for the visit. The browser tests cover a reload.

// Which it says each time a value is sent, or dropped.
beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

/** A server that can be out of reach, and records what reached it. */
function aServer() {
  const received: string[] = [];
  const server = { online: true, received, beforeReply: async () => {} };
  const send = async (key: string, value: string) => {
    if (!server.online) return false;
    received.push(`${key}=${value}`);
    await server.beforeReply();
    return true;
  };
  return { server, send };
}

test("sends what was queued once, and forgets it", async () => {
  const { server, send } = aServer();
  const outbox = createOutbox<string>("sends-once", send);
  await outbox.put("rx", "Mom");

  await outbox.flush();
  await outbox.flush();

  expect(server.received).toEqual(["rx=Mom"]);
  expect(await outbox.entries()).toEqual([]);
});

test("keeps what could not be sent, only the last value of each, until it can be", async () => {
  const { server, send } = aServer();
  const outbox = createOutbox<string>("keeps", send);
  server.online = false;
  await outbox.put("rx", "Mom");
  await outbox.put("rx", "Dad");
  await outbox.put("other", "Me");
  await outbox.flush();
  expect(server.received).toEqual([]);

  server.online = true;
  await outbox.flush();

  expect([...server.received].sort()).toEqual(["other=Me", "rx=Dad"]);
});

test("a value changed while the last one is being sent goes after it, never before", async () => {
  const { server, send } = aServer();
  const outbox = createOutbox<string>("in-order", send);
  await outbox.put("rx", "Mom");
  let second = Promise.resolve();
  server.beforeReply = async () => {
    server.beforeReply = async () => {};
    await outbox.put("rx", "Dad");
    second = outbox.flush();
  };

  await outbox.flush();
  await second;

  expect(server.received).toEqual(["rx=Mom", "rx=Dad"]);
  expect(await outbox.entries()).toEqual([]);
});

test("a send that throws keeps the value, and the others still go", async () => {
  const received: string[] = [];
  const outbox = createOutbox<string>("throws", async (key) => {
    if (key === "bad") throw new Error("unreachable");
    received.push(key);
    return true;
  });
  await outbox.put("bad", "Mom");
  await outbox.put("good", "Dad");

  await outbox.flush();

  expect(received).toEqual(["good"]);
  expect(await outbox.entries()).toEqual([["bad", "Mom"]]);
});

test("drops one, or all", async () => {
  const { server, send } = aServer();
  const outbox = createOutbox<string>("drops", send);
  for (const key of ["a", "b", "c"]) await outbox.put(key, "Mom");

  await outbox.drop("a");
  expect((await outbox.entries()).map(([key]) => key)).toEqual(["b", "c"]);
  await outbox.drop();
  await outbox.flush();

  expect(server.received).toEqual([]);
});

test("a store that will not forget is logged by code only, never with what it holds", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("indexedDB", {
    open: () => {
      throw Object.assign(new Error("no room for Aunt Meera"), { name: "QuotaExceededError" });
    },
  });
  const outbox = createOutbox<string>("logs", async () => true);
  await outbox.put("rx", "Aunt Meera");

  await outbox.drop("rx");

  expect(logged.mock.calls).toEqual([["outbox: logs not forgotten (QuotaExceededError)"]]);
});
