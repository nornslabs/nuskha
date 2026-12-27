import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { realServices } from "@/lib/services/real";
import { fakeServices, fakes } from "@/lib/fakes";
import { cleanupContract } from "../contract/cleanup";
import { databaseContract } from "../contract/database";
import { aMedicine, aMessage, aPrescription, aShareLink } from "../contract/records";

// The real adapter and the real migrations, on a real Postgres behind PostgREST
// (the API Supabase runs). `pnpm test:db` starts both; otherwise this is skipped.
const POSTGREST = process.env.NUSKHA_TEST_POSTGREST_URL;
const URL_BASE = "http://supabase.test";
// The one row `pnpm test:db` adds to auth.users.
const OWNER = { userId: process.env.NUSKHA_TEST_USER_ID, conversationId: null };

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** A key for one database role, signed as Supabase signs its own; `sub` is the signed-in user. */
function keyFor(role: "anon" | "authenticated" | "service_role", sub?: string) {
  const body = `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url({ role, sub })}`;
  const secret = process.env.NUSKHA_TEST_JWT_SECRET ?? "";
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

describe.skipIf(!POSTGREST)("Supabase database", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", URL_BASE);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", keyFor("service_role"));
    // Supabase serves PostgREST under /rest/v1; on its own it serves at the root.
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
      realFetch(String(input).replace(`${URL_BASE}/rest/v1`, POSTGREST!), init),
    );
  });

  databaseContract(() => realServices.database, OWNER, process.env.NUSKHA_TEST_SESSION_ID);

  describe("with files held in memory", () => {
    beforeEach(() => {
      fakes.reset();
      for (const operation of ["save", "delete", "list"] as const) {
        vi.spyOn(realServices.storage, operation).mockImplementation(fakeServices.storage[operation] as never);
      }
    });

    cleanupContract(() => realServices, { userId: OWNER.userId!, conversationId: null });
  });

  test("answers the health check", async () => {
    await expect(realServices.database.ping()).resolves.toBeUndefined();
  });

  test("counts rate limit slots and refuses past the limit", async () => {
    const limit = { key: `test:${randomUUID()}`, limit: 1, windowSeconds: 60 };

    expect(await realServices.database.takeRateLimit(limit)).toEqual({ allowed: true });
    expect(await realServices.database.takeRateLimit(limit)).toMatchObject({ allowed: false });
  });

  describe.each(["anon", "authenticated"] as const)("a browser key (%s) is refused", (role) => {
    const browser = () =>
      createClient(URL_BASE, keyFor(role), { auth: { persistSession: false } });
    const id = randomUUID();

    beforeEach(async () => {
      if (await realServices.database.findPrescription(id)) return;
      await realServices.database.savePrescription(
        aPrescription({ ...OWNER, id, medicines: [aMedicine("Private")] }),
      );
      await realServices.database.addMessage(id, aMessage());
      await realServices.database.saveShareLink(aShareLink(id));
    });

    // Signed-in users may use their own prescriptions; that is covered below.
    test.each([
      ...(role === "anon" ? [["prescriptions", "id"]] : []),
      ["medicines", "prescription_id"],
      ["messages", "prescription_id"],
      ["share_links", "prescription_id"],
      ["rate_limit_slots", "key"],
      ["delete_everything_requests", "user_id"],
      ["medicine_info", "name"],
    ])("to read, add, change or delete %s", async (table, key) => {
      const results = await Promise.all([
        browser().from(table).select("*"),
        browser().from(table).insert({ [key]: randomUUID() } as never),
        browser().from(table).update({ [key]: randomUUID() } as never).eq(key, id),
        browser().from(table).delete().eq(key, id),
      ]);

      for (const { data, error } of results) {
        expect(error?.code).toBe("42501");
        expect(data).toBeNull();
      }
    });

    test("to call the database functions", async () => {
      const results = await Promise.all([
        browser().rpc("ping"),
        browser().rpc("save_prescription", { p_prescription: {}, p_medicines: [] }),
        browser().rpc("take_rate_limit", { p_key: "k", p_limit: 1, p_window_seconds: 1 }),
      ]);

      for (const { error } of results) expect(error?.code).toBe("42501");
    });

    test("and nothing was changed", async () => {
      const found = await realServices.database.findPrescription(id);

      expect(found?.medicines).toHaveLength(1);
      expect(found?.messages).toHaveLength(1);
    });
  });

  test("a signed-in user reaches only their own prescriptions", async () => {
    const prescription = aPrescription({ ...OWNER });
    await realServices.database.savePrescription(prescription);
    const as = (userId: string) =>
      createClient(URL_BASE, keyFor("authenticated", userId), {
        auth: { persistSession: false },
      }).from("prescriptions");
    const stranger = randomUUID();

    const own = await as(OWNER.userId!).select("id").eq("id", prescription.id);
    const [read, changed, deleted] = await Promise.all([
      as(stranger).select("id").eq("id", prescription.id),
      as(stranger).update({ person: "Dad" }).eq("id", prescription.id).select("id"),
      as(stranger).delete().eq("id", prescription.id).select("id"),
    ]);
    const forged = await as(stranger).insert({
      id: randomUUID(),
      user_id: OWNER.userId,
      created_at: prescription.createdAt,
      secret_hash: "forged",
      language: "en-IN",
      status: "ready",
      not_sure_prescription: false,
    } as never);

    expect(own.data).toEqual([{ id: prescription.id }]);
    expect([read.data, changed.data, deleted.data]).toEqual([[], [], []]);
    expect(forged.error?.code).toBe("42501");
    expect(await realServices.database.findPrescription(prescription.id)).toMatchObject({
      person: prescription.person,
    });
  });
});
