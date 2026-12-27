import { randomUUID } from "node:crypto";
import { describe, expect, test, vi } from "vitest";
import { fakeServices } from "@/lib/fakes";
import type { Prescription } from "@/lib/records";
import { runRetentionCleanup } from "@/lib/retention/workflow";
import type { Services } from "@/lib/services/types";
import { aMedicine, aMessage, aPage, aPrescription, aShareLink } from "./records";

const NOW = new Date("2026-12-27T12:00:00.000Z");
const TOMORROW = new Date("2026-12-28T12:00:00.000Z");
const OVER_A_DAY_OLD = "2026-12-26T11:59:00.000Z";
const UNDER_A_DAY_OLD = "2026-12-26T12:01:00.000Z";
// So that hourly runs delete the file before it is a day old, even if one of them fails.
const PHOTO_DUE = "2026-12-26T13:59:00.000Z";
const PHOTO_NOT_DUE = "2026-12-26T14:01:00.000Z";

/**
 * What the cleanup has to do on any database, fake or real. Other records
 * may already be there, so each test looks only at its own. Files are in the
 * fake storage either way.
 */
export function cleanupContract(services: () => Services, owner: Partial<Prescription> & { userId: string }) {
  const file = (path: string) => services().storage.save(path, new Uint8Array([1]), "image/jpeg");
  const files = (id: string) => services().storage.list(`prescriptions/${id}/`);

  /** A two-page prescription with a clip, as an upload leaves it. */
  async function scanned(changes: Partial<Prescription> = {}) {
    const id = randomUUID();
    const clipPath = `prescriptions/${id}/speech-1.wav`;
    const createdAt = changes.createdAt ?? OVER_A_DAY_OLD;
    const pages = [aPage(id, 0, createdAt), aPage(id, 1, createdAt)];
    const prescription = aPrescription({
      ...owner,
      id,
      createdAt,
      photoPath: pages[0].imageUrl,
      medicines: [{ ...aMedicine("Metformin"), clipPath }],
      ...changes,
    });
    await services().database.savePrescription(prescription);
    await services().database.createScanPages(pages);
    for (const path of [clipPath, ...pages.map((page) => page.imageUrl!)]) await file(path);
    return { prescription, pages, clipPath };
  }

  describe("cleanup", () => {
    test("deletes day-old photos of every page and keeps the prescription, medicines, clips and chat", async () => {
      const { database } = services();
      const { prescription, pages, clipPath } = await scanned();
      await database.addMessage(prescription.id, aMessage());
      await database.saveScanTurn({
        scanId: prescription.id,
        userId: owner.userId,
        questionText: "How many days?",
        answerText: "30 days.",
        answerAudioUrl: null,
        grounded: true,
      });

      await runRetentionCleanup(NOW);

      expect(await files(prescription.id)).toEqual([clipPath]);
      expect(await database.findPrescription(prescription.id)).toEqual({
        ...prescription,
        photoPath: null,
        messages: [aMessage()],
      });
      expect(await database.listScanTurns(prescription.id)).toHaveLength(1);
      expect(await database.listScanPages(prescription.id)).toMatchObject(
        pages.map(({ imageHash }) => ({ imageHash, imageUrl: null, status: "extracted" })),
      );
    });

    test("deletes a photo at 22 hours, so that it is gone within 24", async () => {
      const { prescription, clipPath } = await scanned({ createdAt: PHOTO_DUE });

      await runRetentionCleanup(NOW);

      expect(await files(prescription.id)).toEqual([clipPath]);
    });

    test("leaves photos that are not due yet", async () => {
      const { prescription, pages, clipPath } = await scanned({ createdAt: PHOTO_NOT_DUE });

      await runRetentionCleanup(NOW);

      expect((await files(prescription.id)).sort()).toEqual([...pages.map((page) => page.imageUrl), clipPath].sort());
    });

    test("still finds the prescription by its paper after the photo has gone", async () => {
      const { prescription, pages } = await scanned();

      await runRetentionCleanup(NOW);

      const found = await services().database.findUserScanByImageHash(owner.userId, [pages[1].imageHash]);
      expect(found?.id).toBe(prescription.id);
    });

    test.each(["rejected", "failed", "reading"] as const)("deletes a day-old %s scan with all its files", async (status) => {
      const { prescription } = await scanned({ status });
      const fresh = await scanned({ status, createdAt: UNDER_A_DAY_OLD });
      await file(`prescriptions/${prescription.id}/on-no-record.jpg`);

      await runRetentionCleanup(NOW);

      expect(await files(prescription.id)).toEqual([]);
      expect(await services().database.findPrescription(prescription.id)).toBeNull();
      // Its photos were due before it is.
      expect(await files(fresh.prescription.id)).toEqual([fresh.clipPath]);
      expect(await services().database.findPrescription(fresh.prescription.id)).not.toBeNull();
    });

    test("tries a photo again on the next run when it could not be deleted", async () => {
      const kept = await scanned();
      const refused = await scanned({ status: "rejected" });
      const stuck = [kept.pages[1].imageUrl, refused.pages[1].imageUrl];
      const { storage } = services();
      const realDelete = fakeServices.storage.delete;
      const broken = vi.spyOn(storage, "delete").mockImplementation(async (path) => {
        if (stuck.includes(path)) throw Object.assign(new Error("down"), { code: "storage_down" });
        await realDelete(path);
      });
      vi.spyOn(console, "error").mockImplementation(() => {});

      await runRetentionCleanup(NOW);

      expect((await files(kept.prescription.id)).sort()).toEqual([stuck[0], kept.clipPath].sort());
      expect(await files(refused.prescription.id)).toEqual([stuck[1]]);

      broken.mockImplementation(realDelete);
      await runRetentionCleanup(NOW);

      expect(await files(kept.prescription.id)).toEqual([kept.clipPath]);
      expect(await files(refused.prescription.id)).toEqual([]);
      expect(await services().database.findPrescription(refused.prescription.id)).toBeNull();
    });

    test("keeps a scan that becomes a prescription while the cleanup is running", async () => {
      const { database } = services();
      const { prescription } = await scanned({ status: "reading" });
      const list = database.listScansToDelete;
      vi.spyOn(database, "listScansToDelete").mockImplementationOnce(async (before) => {
        const ids = await list(before);
        await database.savePrescription({ ...prescription, status: "ready" });
        return ids;
      });

      await runRetentionCleanup(NOW);

      expect(await database.findPrescription(prescription.id)).toMatchObject({ status: "ready" });
      expect(await database.isKept(prescription.id)).toBe(true);
    });

    test("finishes a delete the user asked for, whatever the scan's age", async () => {
      const { database } = services();
      const { prescription } = await scanned({ createdAt: UNDER_A_DAY_OLD });
      await database.startDeleting(prescription.id);

      await runRetentionCleanup(NOW);

      expect(await database.findPrescription(prescription.id)).toBeNull();
      expect(await files(prescription.id)).toEqual([]);
    });

    test("finds nothing left to do when run again", async () => {
      await scanned();
      await scanned({ status: "failed" });
      await runRetentionCleanup(NOW);

      expect(await runRetentionCleanup(NOW)).toEqual({
        deletedPrescriptions: 0,
        deletedPhotos: 0,
        deletedShareLinks: 0,
        deletedFiles: 0,
      });
    });

    test("ends shared audio at 48 hours, and not while a newer link to it is still open", async () => {
      const { database } = services();
      const { prescription } = await scanned();
      const audioPath = `prescriptions/${prescription.id}/share-en-IN-default.m4a`;
      const link = (expiresAt: string) => ({ ...aShareLink(prescription.id), audioPath, expiresAt });
      const expired = link("2026-12-27T11:59:00.000Z");
      const open = link("2026-12-28T11:59:00.000Z");
      await database.saveShareLink(expired);
      await database.saveShareLink(open);
      await file(audioPath);

      await runRetentionCleanup(NOW);

      expect(await database.findShareLink(expired.token)).toBeNull();
      expect(await database.findShareLink(open.token)).toEqual(open);
      expect(await files(prescription.id)).toContain(audioPath);

      await runRetentionCleanup(TOMORROW);

      expect(await database.findShareLink(open.token)).toBeNull();
      expect(await files(prescription.id)).not.toContain(audioPath);
    });
  });
}
