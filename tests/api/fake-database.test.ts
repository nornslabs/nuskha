import { beforeEach, expect, test } from "vitest";
import { fakes, fakeServices } from "@/lib/fakes";
import { databaseContract } from "../contract/database";
import { aPrescription } from "../contract/records";

beforeEach(() => fakes.reset());

databaseContract(() => fakeServices.database);

test("a failing fake database rejects saves and reads", async () => {
  fakes.fail("database");

  await expect(fakeServices.database.savePrescription(aPrescription())).rejects.toThrow("down");
  await expect(fakeServices.database.findPrescription("any")).rejects.toThrow("down");
});
