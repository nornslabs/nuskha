import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";
import type { StorageService } from "@/lib/services/types";

const bytesOf = async (body: ReadableStream) => new Uint8Array(await new Response(body).arrayBuffer());

/** What any storage service, fake or real, has to do. */
export function storageContract(storage: () => StorageService) {
  describe("files", () => {
    test("reads back a saved file with its type", async () => {
      const path = `prescriptions/${randomUUID()}/photo.jpg`;

      await storage().save(path, new Uint8Array([1, 2, 3]), "image/jpeg");
      const file = await storage().read(path);

      expect(file!.contentType).toBe("image/jpeg");
      expect(await bytesOf(file!.body)).toEqual(new Uint8Array([1, 2, 3]));
    });

    test("saving to the same path again replaces the file", async () => {
      const path = `prescriptions/${randomUUID()}/clip.wav`;
      await storage().save(path, new Uint8Array([1]), "audio/wav");

      await storage().save(path, new Uint8Array([2]), "audio/wav");

      const file = await storage().read(path);
      expect(await bytesOf(file!.body)).toEqual(new Uint8Array([2]));
    });

    test("finds nothing at a path that was never saved", async () => {
      expect(await storage().read(`prescriptions/${randomUUID()}/none.wav`)).toBeNull();
    });
  });
}
