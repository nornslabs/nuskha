import { beforeEach, expect, test } from "vitest";
import { fakes, fakeServices } from "@/lib/fakes";
import { storageContract } from "../contract/storage";

beforeEach(() => fakes.reset());

storageContract(() => fakeServices.storage);

test("a failing fake storage rejects saves and reads", async () => {
  fakes.fail("storage");

  await expect(fakeServices.storage.save("a", new Uint8Array(), "audio/wav")).rejects.toThrow("down");
  await expect(fakeServices.storage.read("a")).rejects.toThrow("down");
});
