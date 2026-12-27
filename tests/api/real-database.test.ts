import { createHash, randomUUID } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { GET } from "@/app/api/scan/[id]/files/[name]/route";
import { POST as scan } from "@/app/api/scan/route";
import { realServices } from "@/lib/services/real";
import { aMedicine, aPrescription } from "../contract/records";

// The real database adapter, with the network replaced: what comes back over it
// is not trusted to have the shape the app expects.
vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/blob")>()),
  get: vi.fn(async () => null),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: "00000000-0000-4000-8000-000000000001", email: "test@example.test" } },
        error: null,
      }),
    },
  }),
}));

const SECRET = "kept-on-the-device";
const id = randomUUID();

/** A prescription as PostgREST returns it, with its medicine and conversation. */
function aRow(medicineChanges: object = {}) {
  const snakeCase = (record: object) =>
    Object.fromEntries(
      Object.entries(record).map(([key, value]) => [
        key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`),
        value,
      ]),
    );
  const secretHash = createHash("sha256").update(SECRET).digest("hex");
  const prescription = aPrescription({ id, secretHash });
  return {
    ...snakeCase(prescription),
    medicines: [{ ...snakeCase(aMedicine("Metformin")), ...medicineChanges }],
    messages: [],
  };
}

let rateLimitReply: unknown;
let prescriptionRow: object;

const getFile = () =>
  GET(
    new Request(`http://app.test/api/scan/${id}/files/photo.jpg`, {
      headers: { "x-prescription-secret": SECRET },
    }),
    { params: Promise.resolve({ id, name: "photo.jpg" }) },
  );

beforeEach(() => {
  rateLimitReply = 0;
  prescriptionRow = aRow();
  vi.stubEnv("NUSKHA_FAKES", "");
  vi.stubEnv("SUPABASE_URL", "https://project.supabase.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "blob-token");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) =>
    Response.json(
      new Request(input, init).url.endsWith("/take_rate_limit") ? rateLimitReply : [prescriptionRow],
    ),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test.each([null, "0", -1, {}])("does not take a rate limit reply of %j to mean allowed", async (reply) => {
  rateLimitReply = reply;

  const response = await scan(new Request("http://app.test/api/scan", { method: "POST" }));

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "unavailable" });
});

test("accepts a row of the expected shape", async () => {
  // Past the prescription and its secret: only the file itself is missing.
  expect((await getFile()).status).toBe(404);
  expect(console.error).not.toHaveBeenCalled();
});

test("refuses a row that is not the expected shape, without logging what is in it", async () => {
  prescriptionRow = aRow({ when_needed: "Metformin when needed" });

  const response = await getFile();

  expect(response.status).toBe(503);
  expect(vi.mocked(console.error).mock.calls.flat().join(" ")).not.toContain("Metformin");
});

test("keeps a turn, without its labels, on a database that has no column for them yet", async () => {
  const sent: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const row = await new Request(input, init).json();
    sent.push(row);
    return "parts" in row
      ? Response.json({ code: "PGRST204" }, { status: 400 })
      : Response.json({ id: "turn", ...row }, { status: 201 });
  });

  const saved = await realServices.database.saveScanTurn({
    scanId: id, userId: randomUUID(), questionText: "How many days?", answerText: "30 days.", answerAudioUrl: null,
    grounded: true, kind: "answer", parts: [],
  });

  expect(saved).toMatchObject({ id: "turn", answerText: "30 days." });
  expect(sent.map((row) => "kind" in row)).toEqual([true, false]);
  const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
  expect(logged).toContain("PGRST204");
  expect(logged).not.toMatch(/How many days|30 days/);
});
