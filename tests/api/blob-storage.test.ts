import { get, list, put } from "@vercel/blob";
import { beforeEach, expect, test, vi } from "vitest";
import { realServices } from "@/lib/services/real";
import { storageContract } from "../contract/storage";

// The real adapter, with Vercel Blob itself replaced: no account is needed, and
// this stand-in keeps Blob's rule that a path is not overwritten unless asked.
vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/blob")>()),
  put: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
}));

const blobs = new Map<string, { data: Buffer; contentType: string }>();

beforeEach(() => {
  blobs.clear();
  vi.mocked(put).mockImplementation(async (path, body, options) => {
    if (blobs.has(path) && !options.allowOverwrite) throw new Error("blob already exists");
    blobs.set(path, { data: body as Buffer, contentType: options.contentType! });
    return {} as Awaited<ReturnType<typeof put>>;
  });
  vi.mocked(list).mockImplementation(async (options) => ({
    blobs: [...blobs.keys()]
      .filter((pathname) => pathname.startsWith(options?.prefix ?? ""))
      .map((pathname) => ({ pathname }) as Awaited<ReturnType<typeof list>>["blobs"][number]),
    hasMore: false,
  }));
  vi.mocked(get).mockImplementation(async (path) => {
    const blob = blobs.get(path);
    if (!blob) return null;
    return {
      statusCode: 200,
      stream: new Blob([new Uint8Array(blob.data)]).stream(),
      blob: { contentType: blob.contentType },
    } as Awaited<ReturnType<typeof get>>;
  });
});

storageContract(() => realServices.storage);

test("stores privately and passes an optional expiry hint", async () => {
  await realServices.storage.save("prescriptions/a/photo.jpg", new Uint8Array([1]), "image/jpeg");
  await realServices.storage.read("prescriptions/a/photo.jpg");

  expect(vi.mocked(put).mock.calls[0][2]).toMatchObject({ access: "private" });
  expect(vi.mocked(put).mock.calls[0][2]).not.toHaveProperty("ttlDays");
  expect(vi.mocked(get).mock.calls[0][1]).toMatchObject({ access: "private" });

  await realServices.storage.save("prescriptions/b/photo.jpg", new Uint8Array([2]), "image/jpeg", { ttlDays: 1 });
  expect(vi.mocked(put).mock.calls[1][2]).toMatchObject({ access: "private", ttlDays: 1 });
});
