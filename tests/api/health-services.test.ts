import { BlobAccessError, BlobNotFoundError, head } from "@vercel/blob";
import { beforeEach, expect, test, vi } from "vitest";
import { GET } from "@/app/api/health/route";

// The real adapters, with the network replaced: global fetch for Sarvam and
// Supabase, and `head` for Blob, which does not go through global fetch.
vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/blob")>()),
  head: vi.fn(),
}));

const SECRETS = ["sk-sarvam-secret", "sb_secret_service", "vercel_blob_rw_secret"];

const get = () => GET(new Request("http://localhost/api/health"));

let requests: Request[] = [];
let respond: (url: string) => Response;

beforeEach(() => {
  requests = [];
  respond = (url) => Response.json(url.endsWith("/take_rate_limit") ? 0 : {});
  vi.stubEnv("NUSKHA_FAKES", "");
  vi.stubEnv("SARVAM_API_KEY", SECRETS[0]);
  vi.stubEnv("SUPABASE_URL", "https://project.supabase.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", SECRETS[1]);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", SECRETS[2]);
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(request);
    return respond(request.url);
  });
  vi.mocked(head).mockReset().mockRejectedValue(new BlobNotFoundError());
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test("asks each real service, and a missing ping file still counts as reachable", async () => {
  const response = await get();
  const body = await response.text();

  expect(JSON.parse(body)).toEqual({ sarvam: "ok", database: "ok", storage: "ok" });
  expect(requests.map((request) => new URL(request.url).pathname).sort()).toEqual([
    "/doc-ai/v1/capabilities",
    "/rest/v1/rpc/ping",
    // The visitor limit, counted in the database so every instance shares it.
    "/rest/v1/rpc/take_rate_limit",
  ]);
  expect(head).toHaveBeenCalledOnce();
  for (const secret of SECRETS) expect(body).not.toContain(secret);
});

test("reports each service that refuses our credentials", async () => {
  respond = () => Response.json({ message: "bad key sk-sarvam-secret" }, { status: 401 });
  vi.mocked(head).mockRejectedValue(new BlobAccessError());

  const response = await get();

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    sarvam: "unreachable",
    database: "unreachable",
    storage: "unreachable",
  });
});

test("reports services whose settings are missing, without calling them", async () => {
  vi.stubEnv("SARVAM_API_KEY", "");
  vi.stubEnv("SUPABASE_URL", "");

  const response = await get();

  expect(await response.json()).toMatchObject({
    sarvam: "unreachable",
    database: "unreachable",
  });
  expect(requests).toEqual([]);
});

test.each(["production", "preview"])("refuses the fake switch on a %s deployment", async (env) => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("VERCEL_ENV", env);

  await expect(get()).rejects.toThrow("NUSKHA_FAKES");
});
