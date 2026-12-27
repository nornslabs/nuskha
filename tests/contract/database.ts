import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";
import type { Prescription } from "@/lib/records";
import type { ScanWorkflowState } from "@/lib/scan/types";
import type { DatabaseService, MedicineInfoRecord } from "@/lib/services/types";
import { aMedicine, aMessage, aPage, aPrescription, aShareLink } from "./records";

const aWorkflowState: ScanWorkflowState = {
  firstPageOnly: false,
  gateJobId: "gate",
  readJobId: "read",
  gateRequestKey: "gate-key",
  readRequestKey: "read-key",
  confirmedReadAnyway: false,
  partial: false,
  lastProgressAt: "2026-12-25T10:30:00.000Z",
};

/**
 * What any database service, fake or real, has to do. `owner` is merged into
 * every prescription, for a database that requires one to have a user.
 * `sessionId` is a login session of that user.
 */
export function databaseContract(database: () => DatabaseService, owner: Partial<Prescription> = {}, sessionId: string = randomUUID()) {
  const owned = (changes: Partial<Prescription> = {}) => aPrescription({ ...owner, ...changes });

  describe("conversations", () => {
    test("keeps the login session a conversation was started in", async () => {
      const userId = owner.userId ?? randomUUID();

      const created = await database().createConversation(undefined, userId, sessionId);

      expect(await database().findConversation(created.id)).toMatchObject({ userId, sessionId });
    });
  });

  describe("questions and answers", () => {
    const userId = owner.userId ?? randomUUID();
    const turn = (scanId: string, questionText: string) => ({
      scanId, userId, questionText, answerText: `About ${questionText}`, answerAudioUrl: null, grounded: true,
    });

    test("keeps what kind of answer it was, and each part with where it came from", async () => {
      const scan = owned({ userId });
      await database().savePrescription(scan);
      const kind = "consult" as const;
      const parts = [
        { source: "prescription" as const, text: "Take it after food.", sources: [{ medicine: "Metformin", originalLine: "Metformin PC" }] },
        { source: null, text: "Please consult your pharmacist.", sources: [] },
      ];

      await database().saveScanTurn({ ...turn(scan.id, "Can I stop?"), kind, parts });

      expect(await database().listScanTurns(scan.id)).toMatchObject([{ kind, parts }]);
    });

    test("opens a turn saved without them", async () => {
      const scan = owned({ userId });
      await database().savePrescription(scan);

      await database().saveScanTurn(turn(scan.id, "How many days?"));

      expect(await database().listScanTurns(scan.id)).toMatchObject([
        { questionText: "How many days?", kind: "answer", parts: [] },
      ]);
    });

    test("gives the newest turns of a conversation, oldest first, and only this user's", async () => {
      const conversation = await database().createConversation(undefined, userId);
      const earlier = owned({ userId, conversationId: conversation.id });
      const scan = owned({ userId, conversationId: conversation.id });
      const elsewhere = owned({ userId });
      for (const rx of [earlier, scan, elsewhere]) await database().savePrescription(rx);
      for (const [rx, question] of [[earlier, "one"], [scan, "two"], [elsewhere, "not here"], [scan, "three"]] as const) {
        await database().saveScanTurn(turn(rx.id, question));
        // Times are kept to the millisecond by the fake.
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      const recent = (id: string, limit: number, conversationId: string | null = conversation.id) =>
        database().listRecentTurns({ userId: id, scanId: scan.id, conversationId, limit });

      expect((await recent(userId, 2)).map(({ questionText }) => questionText)).toEqual(["two", "three"]);
      expect((await recent(userId, 6)).map(({ scanId }) => scanId)).toEqual([earlier.id, scan.id, scan.id]);
      expect((await recent(userId, 6, null)).map(({ questionText }) => questionText)).toEqual(["two", "three"]);
      expect(await recent(randomUUID(), 6)).toEqual([]);
    });
  });

  describe("everything one user has", () => {
    const EARLIER = "2020-01-01T00:00:00.000Z";
    const BETWEEN = new Date("2020-06-01T00:00:00.000Z");
    const LATER = "2021-01-01T00:00:00.000Z";
    const userId = owner.userId ?? randomUUID();

    test("lists scans in any status up to a time, and nobody else's", async () => {
      const read = owned({ userId, status: "ready", createdAt: EARLIER });
      const refused = owned({ userId, status: "rejected", createdAt: EARLIER });
      const newer = owned({ userId, createdAt: LATER });
      for (const rx of [read, refused, newer]) await database().savePrescription(rx);

      const ids = await database().listUserScanIds(userId, BETWEEN);

      expect(ids).toEqual(expect.arrayContaining([read.id, refused.id]));
      expect(ids).not.toContain(newer.id);
      expect(await database().listUserScanIds(randomUUID(), BETWEEN)).toEqual([]);
    });

    test("a scan being deleted is in no list and not found by its paper, but is still on record", async () => {
      const conversation = await database().createConversation(undefined, userId);
      const scan = owned({ userId, conversationId: conversation.id, createdAt: LATER });
      await database().savePrescription(scan);
      await database().createScanPages([aPage(scan.id, 0, LATER)]);
      const hash = `hash-${scan.id}-0`;
      const listed = async () => [
        ...(await database().listUserPrescriptions(userId)),
        ...(await database().listConversationScans(conversation.id)),
      ].filter(({ id }) => id === scan.id).length;
      expect(await listed()).toBe(2);
      expect((await database().findUserScanByImageHash(userId, [hash]))?.id).toBe(scan.id);
      expect(await database().isKept(scan.id)).toBe(true);

      await database().startDeleting(scan.id);

      expect(await listed()).toBe(0);
      expect(await database().listUserConversationCounts(userId)).not.toHaveProperty(conversation.id);
      expect(await database().findUserScanByImageHash(userId, [hash])).toBeNull();
      expect(await database().isKept(scan.id)).toBe(false);
      expect(await database().findPrescription(scan.id)).not.toBeNull();
      // Whatever its age, so that the cleanup finishes it.
      expect(await database().listScansToDelete(BETWEEN)).toContain(scan.id);
      expect(await database().listUserScanIds(userId, new Date(LATER))).toContain(scan.id);
      expect(await database().isKept(randomUUID())).toBe(false);
    });

    test("remembers the latest time everything was deleted up to", async () => {
      const [earlier, later] = [new Date(EARLIER), new Date(LATER)];
      expect(await database().deletedEverythingUpTo(randomUUID())).toBeNull();

      await database().recordDeleteEverything(userId, later);
      // One that waited longer on another device.
      await database().recordDeleteEverything(userId, earlier);

      expect(await database().deletedEverythingUpTo(userId)).toEqual(later);
    });

    test("deletes a conversation only once it holds no scan, and only its owner's", async () => {
      const empty = await database().createConversation(undefined, userId);
      const used = await database().createConversation(undefined, userId);
      await database().savePrescription(owned({ userId, conversationId: used.id }));
      const now = new Date(Date.now() + 60_000);

      await database().deleteEmptyConversations(randomUUID(), now);
      await database().deleteEmptyConversations(userId, BETWEEN);
      expect(await database().findConversation(empty.id)).not.toBeNull();

      await database().deleteEmptyConversations(userId, now);

      expect(await database().findConversation(empty.id)).toBeNull();
      expect(await database().findConversation(used.id)).not.toBeNull();
    });
  });

  describe("prescriptions", () => {
    test("reads back a saved prescription with its medicines in order", async () => {
      const prescription = owned({
        medicines: [aMedicine("Pantoprazole"), aMedicine("Metformin")],
      });

      await database().savePrescription(prescription);

      expect(await database().findPrescription(prescription.id)).toEqual({
        ...prescription,
        messages: [],
      });
    });

    test("saving again replaces the prescription and its medicines", async () => {
      const first = owned({ status: "reading", medicines: [aMedicine("Old")] });
      await database().savePrescription(first);
      const second = { ...first, status: "ready" as const, medicines: [aMedicine("New")] };

      await database().savePrescription(second);

      expect(await database().findPrescription(first.id)).toEqual({ ...second, messages: [] });
    });

    test("saving back what was read does not duplicate or change messages", async () => {
      const prescription = owned();
      await database().savePrescription(prescription);
      await database().addMessage(prescription.id, aMessage());
      const read = (await database().findPrescription(prescription.id))!;

      await database().savePrescription(read);

      expect(await database().findPrescription(prescription.id)).toEqual(read);
    });

    test("keeps the first creation time and device secret when saved again", async () => {
      const first = owned();
      await database().savePrescription(first);

      await database().savePrescription({
        ...first,
        createdAt: "2030-01-01T00:00:00.000Z",
        secretHash: "someone-else",
      });

      expect(await database().findPrescription(first.id)).toMatchObject({
        createdAt: first.createdAt,
        secretHash: first.secretHash,
      });
    });

    const CHOSEN = new Date("2026-12-26T10:00:00.000Z");
    const minutesAfter = (minutes: number) => new Date(CHOSEN.getTime() + minutes * 60_000);

    test("a name chosen earlier but told later does not replace a newer one", async () => {
      const userId = owner.userId ?? randomUUID();
      const prescription = owned({ userId, person: null });
      await database().savePrescription(prescription);

      expect(await database().setPerson(prescription.id, userId, "Dad", CHOSEN)).toBe("saved");
      expect(await database().setPerson(prescription.id, userId, "Mom", minutesAfter(-10))).toBe("superseded");
      expect((await database().findPrescription(prescription.id))?.person).toBe("Dad");

      expect(await database().setPerson(prescription.id, userId, "Me", minutesAfter(10))).toBe("saved");
      expect((await database().findPrescription(prescription.id))?.person).toBe("Me");
    });

    test("of two names chosen at about the same time, the one told last stays", async () => {
      const userId = owner.userId ?? randomUUID();
      const prescription = owned({ userId, person: null });
      await database().savePrescription(prescription);

      // A slow connection makes the first look a little later than it was.
      await database().setPerson(prescription.id, userId, "Dad", CHOSEN);
      expect(await database().setPerson(prescription.id, userId, "Mom", new Date(CHOSEN.getTime() - 5_000))).toBe("saved");

      expect((await database().findPrescription(prescription.id))?.person).toBe("Mom");
    });

    test("names who a prescription is for, and changes nothing else", async () => {
      const userId = owner.userId ?? randomUUID();
      const prescription = owned({ userId, person: null, medicines: [aMedicine("Metformin")] });
      await database().savePrescription(prescription);
      const before = (await database().findPrescription(prescription.id))!;

      expect(await database().setPerson(prescription.id, userId, "Dad", CHOSEN)).toBe("saved");

      expect(await database().findPrescription(prescription.id)).toEqual({ ...before, person: "Dad" });
    });

    test("names nothing for another user or an unknown id", async () => {
      const userId = owner.userId ?? randomUUID();
      const prescription = owned({ userId });
      await database().savePrescription(prescription);

      expect(await database().setPerson(prescription.id, randomUUID(), "Dad", CHOSEN)).toBe("missing");
      expect(await database().setPerson(randomUUID(), userId, "Dad", CHOSEN)).toBe("missing");
      expect(await database().setPerson("not-an-id", userId, "Dad", CHOSEN)).toBe("missing");

      expect((await database().findPrescription(prescription.id))?.person).toBe(prescription.person);
    });

    test("a save begun before the name was chosen does not undo it", async () => {
      const userId = owner.userId ?? randomUUID();
      const read = owned({ userId, person: null });
      await database().savePrescription(read);
      await database().createScanWorkflow({ prescriptionId: read.id, state: aWorkflowState });
      const leaseToken = randomUUID();
      await database().claimScanStep(read.id, leaseToken, 60);
      await database().setPerson(read.id, userId, "Dad", CHOSEN);

      await database().savePrescription({ ...read, summary: "Saved late." });
      expect(await database().findPrescription(read.id)).toMatchObject({ person: "Dad", summary: "Saved late." });

      expect(await database().finishScanStep(read.id, leaseToken, aWorkflowState, { ...read, summary: "Read late." })).toBe(true);
      expect(await database().findPrescription(read.id)).toMatchObject({ person: "Dad", summary: "Read late." });
    });

    test("a failed save leaves the earlier one untouched", async () => {
      const first = owned({ medicines: [aMedicine("Kept")] });
      await database().savePrescription(first);
      const broken = aMedicine("Broken");

      await expect(
        database().savePrescription({
          ...first,
          status: "ready",
          medicines: [{ ...broken, name: { value: "x", state: "sure" as "ok" } }],
        }),
      ).rejects.toThrow();

      expect(await database().findPrescription(first.id)).toEqual({ ...first, messages: [] });
    });

    test("finds nothing for an unknown or malformed id", async () => {
      expect(await database().findPrescription(randomUUID())).toBeNull();
      expect(await database().findPrescription("not-an-id")).toBeNull();
    });

    test("changing a record after saving or reading it changes nothing stored", async () => {
      const prescription = owned({ medicines: [aMedicine("Stored")] });
      await database().savePrescription(prescription);
      prescription.medicines[0].originalLine.value = "changed";
      const read = await database().findPrescription(prescription.id);
      read!.medicines[0].originalLine.value = "changed";

      const again = await database().findPrescription(prescription.id);

      expect(again!.medicines[0].originalLine.value).toBe("Stored 1-0-1 PC x 30 days");
    });
  });

  describe("messages", () => {
    test("reads back messages in the order they were added", async () => {
      const prescription = owned();
      await database().savePrescription(prescription);
      const question = aMessage({ sender: "patient", text: "How many days?", spoken: true });
      const answer = aMessage({
        sender: "nuskha",
        text: "30 days.",
        grounded: true,
        originalLine: "Metformin 1-0-1 x 30 days",
        clipPath: `prescriptions/${prescription.id}/answer.wav`,
      });

      await database().addMessage(prescription.id, question);
      await database().addMessage(prescription.id, answer);
      // Saving the prescription again keeps the conversation.
      await database().savePrescription(prescription);

      const found = await database().findPrescription(prescription.id);
      expect(found!.messages).toEqual([question, answer]);
    });

    test("refuses a message for a prescription that does not exist", async () => {
      await expect(database().addMessage(randomUUID(), aMessage())).rejects.toThrow();
    });
  });

  describe("reminders", () => {
    test("changing a reminder without naming its end keeps the end it had", async () => {
      const userId = owner.userId ?? randomUUID();
      const prescription = owned({ userId });
      await database().savePrescription(prescription);
      const reminder = { userId, scanId: prescription.id, timeOfDay: "08:30" };
      await database().upsertReminder({ ...reminder, days: 7, endsAt: "2027-01-01T00:00:00.000Z", enabled: true });

      await database().upsertReminder({ ...reminder, enabled: false });

      const [saved] = await database().getRemindersForScan(prescription.id, userId);
      expect(saved).toMatchObject({ days: 7, enabled: false });
      expect(Date.parse(saved.endsAt!)).toBe(Date.parse("2027-01-01T00:00:00.000Z"));
    });
  });

  describe("medicine information", () => {
    const record = (changes: Partial<MedicineInfoRecord> = {}): MedicineInfoRecord => ({
      name: `medicine ${randomUUID()}`, labelId: "label-1", uses: ["type 2 diabetes mellitus"], sideEffects: ["diarrhea", "nausea"],
      fetchedAt: "2026-12-27T10:00:00.000Z", ...changes,
    });

    test("reads back what a label says, by name", async () => {
      const saved = record();
      await database().saveMedicineInfo(saved);

      expect(await database().findMedicineInfo(saved.name)).toEqual(saved);
      expect(await database().findMedicineInfo("never looked up")).toBeNull();
    });

    test("remembers that there is no label, and replaces it when there is", async () => {
      const none = record({ labelId: null, uses: [], sideEffects: [] });
      await database().saveMedicineInfo(none);
      expect(await database().findMedicineInfo(none.name)).toEqual(none);

      const later = record({ name: none.name, fetchedAt: "2027-01-27T10:00:00.000Z" });
      await database().saveMedicineInfo(later);

      expect(await database().findMedicineInfo(none.name)).toEqual(later);
    });
  });

  describe("share links", () => {
    test("reads back a share link by its token", async () => {
      const prescription = owned();
      await database().savePrescription(prescription);
      const link = aShareLink(prescription.id);

      await database().saveShareLink(link);

      expect(await database().findShareLink(link.token)).toEqual(link);
      expect(await database().findShareLink(`${link.token}x`)).toBeNull();
    });

    test("removes one prescription's share links and names their audio", async () => {
      const [prescription, other] = [owned(), owned()];
      await database().savePrescription(prescription);
      await database().savePrescription(other);
      const link = aShareLink(prescription.id);
      const kept = aShareLink(other.id);
      await database().saveShareLink(link);
      await database().saveShareLink(kept);

      expect(await database().deleteShareLinks(prescription.id)).toEqual([link.audioPath]);

      expect(await database().findShareLink(link.token)).toBeNull();
      expect(await database().findShareLink(kept.token)).toEqual(kept);
    });

    test("refuses a token that is already taken", async () => {
      const prescription = owned();
      await database().savePrescription(prescription);
      const link = aShareLink(prescription.id);
      await database().saveShareLink(link);

      await expect(database().saveShareLink(link)).rejects.toThrow();
    });

    test("refuses a share link for a prescription that does not exist", async () => {
      await expect(database().saveShareLink(aShareLink(randomUUID()))).rejects.toThrow();
    });
  });
}
