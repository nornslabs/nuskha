import { expect, test, vi } from "vitest";
import { getSessionUser } from "@/lib/auth/session";
import { fakes } from "@/lib/fakes";

const { ask } = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock("next/headers", () => ({ headers: ask, cookies: ask }));

/** What Next throws to say that a page must be drawn for each request. */
const nextInternal = Object.assign(new Error("Dynamic server usage"), { digest: "DYNAMIC_SERVER_USAGE" });

test.each(["1", ""])("an error Next throws for itself is passed on, with fakes %j", async (on) => {
  fakes.reset();
  vi.stubEnv("NUSKHA_FAKES", on);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  ask.mockRejectedValue(nextInternal);

  await expect(getSessionUser()).rejects.toBe(nextInternal);
});

test("outside of a request there are no headers to read", async () => {
  fakes.reset();
  vi.stubEnv("NUSKHA_FAKES", "1");
  ask.mockRejectedValue(new Error("`headers` was called outside a request scope."));

  expect(await getSessionUser()).toMatchObject({ email: "patient@example.test" });
});
