import "server-only";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { state } from "@/lib/fakes/state";
import { NO_STORE } from "@/lib/no-store";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type SessionUser = {
  id: string;
  email: string | null;
  /** The `auth.sessions` row this login belongs to. */
  sessionId?: string | null;
};

const DEFAULT_FAKE_USER: SessionUser = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "patient@example.test",
};

function isFakesEnabled(): boolean {
  if (process.env.NUSKHA_FAKES !== "1") return false;
  if (["production", "preview"].includes(process.env.VERCEL_ENV ?? "")) return false;
  return true;
}

/** Pages have no request to pass on. Null outside of one, as in a test of a route. */
async function pageHeaders(): Promise<Pick<Headers, "get"> | null> {
  try {
    return await headers();
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

type ServerClient = Awaited<ReturnType<typeof createServerSupabaseClient>>;

/** A login without a readable session id is still a login, so failure gives null. */
async function readSessionId(supabase: ServerClient): Promise<string | null> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error) console.warn(`auth: session id unavailable: ${error.message}`);
    return data?.claims.session_id ?? null;
  } catch (error) {
    console.warn("auth: session id unavailable", error);
    return null;
  }
}

/**
 * Reads the authenticated user from the Supabase session cookie, or from
 * fake auth state when NUSKHA_FAKES=1 in local dev/tests.
 */
export async function getSessionUser(request?: Request): Promise<SessionUser | null> {
  if (isFakesEnabled()) {
    if (state.authUser.has("current")) {
      return state.authUser.get("current") ?? null;
    }
    const sent = request?.headers ?? (await pageHeaders());
    const headerUserId = sent?.get("x-test-user-id")?.trim();
    if (headerUserId) {
      return { id: headerUserId, email: null };
    }
    return DEFAULT_FAKE_USER;
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;
    return { id: user.id, email: user.email ?? null, sessionId: await readSessionId(supabase) };
  } catch (error) {
    // Next's own, which says that the page needs a request, is not for us to handle.
    unstable_rethrow(error);
    return null;
  }
}

/** For what waited on a device until someone else had signed in. It stays there for its own account. */
export function differentAccountResponse(): Response {
  return Response.json({ error: "different_account" }, { status: 409, ...NO_STORE });
}

export function unauthorizedResponse(): Response {
  return Response.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
}
