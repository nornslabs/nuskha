// What deleting needs from the database: the cleanup, and the user's own deletes.
import "server-only";
import { createAdminClient } from "@/lib/db";
import { shareLinkSchema } from "@/lib/records";
import { allRows, camelKeys, check, IDS_PER_REQUEST, parse, UUID } from "./database-rows";
import type { DatabaseService } from "./types";

type RetentionQueries = Pick<
  DatabaseService,
  | "startDeleting"
  | "startDeletingAbandoned"
  | "isKept"
  | "listScansToDelete"
  | "recordDeleteEverything"
  | "deletedEverythingUpTo"
  | "listUserScanIds"
  | "listPhotos"
  | "forgetPhotos"
  | "listExpiredShareLinks"
  | "deleteShareLink"
  | "isAudioShared"
  | "deleteEmptyConversations"
>;

// A scan no one can open as a prescription, once it is old enough.
const ABANDONED = "status.neq.ready,user_id.is.null";
const DELETING = "delete_requested_at.not.is.null";

const markDeleting = (id: string) =>
  createAdminClient().from("prescriptions").update({ delete_requested_at: new Date().toISOString() }).eq("id", id);

export const supabaseRetention: RetentionQueries = {
  async startDeleting(id) {
    check("start deleting", await markDeleting(id));
  },

  async startDeletingAbandoned(id) {
    const result = await markDeleting(id)
      .or(`${ABANDONED},${DELETING}`)
      // PostgREST looks for the columns of an `or` in what comes back.
      .select("id, status, user_id, delete_requested_at");
    check("start deleting abandoned", result);
    return (result.data ?? []).length > 0;
  },

  async isKept(id) {
    const result = await createAdminClient()
      .from("prescriptions")
      .select("id")
      .eq("id", id)
      .is("delete_requested_at", null)
      .maybeSingle();
    check("find kept scan", result);
    return result.data !== null;
  },

  async listScansToDelete(before) {
    const rows = await allRows("list scans to delete", (from, to) =>
      createAdminClient()
        .from("prescriptions")
        .select("id")
        .or(`${DELETING},and(created_at.lte."${before.toISOString()}",or(${ABANDONED}))`)
        .order("id")
        .range(from, to),
    );
    return rows.map((row) => row.id as string);
  },

  async recordDeleteEverything(userId, upTo) {
    const row = { user_id: userId, up_to: upTo.toISOString() };
    const requests = () => createAdminClient().from("delete_everything_requests");
    check("record delete everything", await requests().upsert(row, { onConflict: "user_id", ignoreDuplicates: true }));
    check("move delete everything on", await requests().update(row).eq("user_id", userId).lt("up_to", row.up_to));
  },

  async deletedEverythingUpTo(userId) {
    if (!UUID.test(userId)) return null;
    const result = await createAdminClient()
      .from("delete_everything_requests")
      .select("up_to")
      .eq("user_id", userId)
      .maybeSingle();
    check("find delete everything", result);
    return result.data ? new Date(result.data.up_to as string) : null;
  },

  async listUserScanIds(userId, before) {
    if (!UUID.test(userId)) return [];
    const rows = await allRows("list user scans", (from, to) =>
      createAdminClient()
        .from("prescriptions")
        .select("id")
        .eq("user_id", userId)
        .lte("created_at", before.toISOString())
        .order("id")
        .range(from, to),
    );
    return rows.map((row) => row.id as string);
  },

  async listPhotos(before) {
    const [first, pages] = await Promise.all([
      allRows("list photos", (from, to) =>
        createAdminClient()
          .from("prescriptions")
          .select("id, photo_path")
          .lte("created_at", before.toISOString())
          .not("photo_path", "is", null)
          .order("id")
          .range(from, to),
      ),
      allRows("list page photos", (from, to) =>
        createAdminClient()
          .from("scan_pages")
          .select("scan_id, image_url, prescriptions!inner(created_at)")
          .lte("prescriptions.created_at", before.toISOString())
          .not("image_url", "is", null)
          .order("id")
          .range(from, to),
      ),
    ]);
    return [
      ...first.map((row) => ({ prescriptionId: row.id as string, path: row.photo_path as string })),
      ...pages.map((row) => ({ prescriptionId: row.scan_id as string, path: row.image_url as string })),
    ];
  },

  async forgetPhotos(prescriptionId, paths) {
    const client = createAdminClient();
    const [prescription, pages] = await Promise.all([
      client.from("prescriptions").update({ photo_path: null }).eq("id", prescriptionId).in("photo_path", paths),
      client.from("scan_pages").update({ image_url: null }).eq("scan_id", prescriptionId).in("image_url", paths),
    ]);
    check("forget photo", prescription);
    check("forget page photos", pages);
  },

  async listExpiredShareLinks(now) {
    const rows = await allRows("list expired share links", (from, to) =>
      createAdminClient()
        .from("share_links")
        .select("*")
        .lte("expires_at", now.toISOString())
        .order("token")
        .range(from, to),
    );
    return rows.map((row) => parse("list expired share links", shareLinkSchema, camelKeys(row)));
  },

  async deleteShareLink(token) {
    check("delete share link", await createAdminClient().from("share_links").delete().eq("token", token));
  },

  async isAudioShared(audioPath, now) {
    const result = await createAdminClient()
      .from("share_links")
      .select("token")
      .eq("audio_path", audioPath)
      .gt("expires_at", now.toISOString())
      .limit(1);
    check("find open share link", result);
    return (result.data ?? []).length > 0;
  },

  async deleteEmptyConversations(userId, before) {
    if (!UUID.test(userId)) return;
    const rows = await allRows("list empty conversations", (from, to) =>
      createAdminClient()
        .from("conversations")
        .select("id, prescriptions(id)")
        .eq("user_id", userId)
        .lte("created_at", before.toISOString())
        .is("prescriptions", null)
        .order("id")
        .range(from, to),
    );
    const ids = rows.map((row) => row.id as string);
    for (let start = 0; start < ids.length; start += IDS_PER_REQUEST) {
      check(
        "delete empty conversations",
        await createAdminClient()
          .from("conversations")
          .delete()
          .eq("user_id", userId)
          .in("id", ids.slice(start, start + IDS_PER_REQUEST)),
      );
    }
  },
};
