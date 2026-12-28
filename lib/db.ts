import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "@/lib/env";

const DB_TIMEOUT_MS = 15_000;

let cached: { url: string; key: string; client: SupabaseClient } | null = null;

/** Full-access client: the service key bypasses row level security. */
export function createAdminClient() {
  const url = requireEnv("SUPABASE_URL");
  const key = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (cached && cached.url === url && cached.key === key) return cached.client;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    db: { timeout: DB_TIMEOUT_MS },
  });
  cached = { url, key, client };
  return client;
}
