import { expect, test, vi } from "vitest";
import { createAccountOutbox } from "@/lib/saved/account-outbox";

function anOutbox(name: string) {
  const sent: string[] = [];
  const outbox = createAccountOutbox<string>(name, async (account, id, value) => {
    sent.push(`${account}: ${id}=${value}`);
    return true;
  });
  return { outbox, sent };
}

test("what one account left waits for it, and is never sent as another", async () => {
  const { outbox, sent } = anOutbox("waits");
  await outbox.put("ana", "rx-1", "Mom");
  await outbox.put("ben", "rx-2", "Dad");

  await outbox.flush("ben");
  await outbox.flush(null);

  expect(sent).toEqual(["ben: rx-2=Dad"]);
  expect(await outbox.entries("ben")).toEqual([]);
  expect(await outbox.entries("ana")).toEqual([["rx-1", "Mom"]]);

  await outbox.flush("ana");
  expect(sent).toEqual(["ben: rx-2=Dad", "ana: rx-1=Mom"]);
});

test("forgetting one account's leaves the other's", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { outbox, sent } = anOutbox("forgets");
  await outbox.put("ana", "rx-1", "Mom");
  await outbox.put("ben", "rx-2", "Dad");
  await outbox.put("ben", "rx-3", "Me");

  await outbox.drop("ben", "rx-2");
  expect(await outbox.entries("ben")).toEqual([["rx-3", "Me"]]);
  await outbox.drop("ben");
  await outbox.flush("ben");
  await outbox.flush("ana");

  expect(sent).toEqual(["ana: rx-1=Mom"]);
});
