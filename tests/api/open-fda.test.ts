/** The real openFDA adapter, with the network stubbed. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { realServices } from "@/lib/services/real";
import { watchLogs } from "../agent/scripted";

const find = (...ingredients: string[]) => realServices.medicineLabels.find(ingredients);
const answering = (status: number, body: unknown) => {
  const fetch = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const search = (fetch: ReturnType<typeof answering>) => new URL(String(fetch.mock.calls[0][0])).searchParams.get("search");

beforeEach(() => {
  vi.stubEnv("OPENFDA_API_KEY", "");
});

test("asks for the exact name, alone or with a salt, among medicines taken by mouth", async () => {
  const fetch = answering(200, { results: [{ id: "a" }] });

  expect(await find("metformin")).toEqual([{ id: "a" }]);

  expect(String(fetch.mock.calls[0][0])).toMatch(/^https:\/\/api\.fda\.gov\/drug\/label\.json\?/);
  expect(search(fetch)).toContain('openfda.generic_name.exact:"METFORMIN"');
  expect(search(fetch)).toContain('openfda.generic_name.exact:"METFORMIN HYDROCHLORIDE"');
  expect(search(fetch)).toContain('AND openfda.route.exact:"ORAL"');
});

test("a salt that is written is asked for, wherever the label gives it", async () => {
  const fetch = answering(200, { results: [] });

  await find("metoprolol succinate");

  expect(search(fetch)).toBe(
    '(openfda.generic_name.exact:"METOPROLOL SUCCINATE" OR (openfda.generic_name.exact:"METOPROLOL" AND openfda.substance_name.exact:"METOPROLOL SUCCINATE")) AND openfda.route.exact:"ORAL"',
  );
});

test("several labels are read, those for prescription medicines first", async () => {
  const fetch = answering(200, { results: [] });

  await find("finasteride");

  const { searchParams } = new URL(String(fetch.mock.calls[0][0]));
  expect(Object.fromEntries(searchParams)).toMatchObject({ limit: "10", sort: "openfda.product_type.exact:desc" });
});

test("a mineral is not asked for with another salt, which would be another medicine", async () => {
  const fetch = answering(200, { results: [] });

  await find("calcium");

  expect(search(fetch)).toBe('(openfda.generic_name.exact:"CALCIUM") AND openfda.route.exact:"ORAL"');
});

test("asks for every ingredient of a combination at once", async () => {
  const fetch = answering(200, { results: [] });

  await find("telmisartan", "amlodipine");

  expect(search(fetch)).toBe(
    'openfda.generic_name:"TELMISARTAN" AND openfda.generic_name:"AMLODIPINE" AND openfda.route.exact:"ORAL"',
  );
});

describe("the key", () => {
  test("goes as the user name, and never into the address", async () => {
    vi.stubEnv("OPENFDA_API_KEY", "secret-key");
    const fetch = answering(200, { results: [] });

    await find("metformin");

    const [url, init] = fetch.mock.calls[0];
    expect(new Headers(init.headers).get("authorization")).toBe(`Basic ${btoa("secret-key:")}`);
    expect(String(url)).not.toContain("secret-key");
  });

  test("is not needed", async () => {
    const fetch = answering(200, { results: [] });

    await find("metformin");

    expect(new Headers(fetch.mock.calls[0][1].headers).has("authorization")).toBe(false);
  });
});

test("no match is an empty list", async () => {
  answering(404, { error: { code: "NOT_FOUND", message: "No matches found!" } });

  expect(await find("aceclofenac")).toEqual([]);
});

test.each([
  ["a limit", 429, { error: { code: "OVER_RATE_LIMIT" } }],
  ["a refused key", 403, { error: { code: "API_KEY_INVALID" } }],
  ["an outage", 503, "down"],
  ["a page that is not there", 404, { message: "gone" }],
  ["an answer of another shape", 200, { rows: [] }],
])("%s is an error, never 'no match', and says nothing of what was asked", async (_case, status, body) => {
  const logs = watchLogs();
  answering(status, body);

  const failure = await find("metformin").catch((error: Error) => error);

  expect(failure).toBeInstanceOf(Error);
  expect(String((failure as Error).message)).not.toMatch(/metformin/i);
  expect(logs()).not.toMatch(/metformin/i);
});
