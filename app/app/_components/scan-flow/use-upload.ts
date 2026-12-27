// The chosen file, from the choosing to the server having it.
import { useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { keepPhoto } from "../../_photo/keep-photo";
import { stoppedOffline } from "../../_nav/navigation";
import * as api from "../scan-api";
import { deletedEverythingSince } from "./delete-everything";
import { flushDeletes, whatIsGoing } from "./going";
import { deleteFromServer } from "./pending-deletes";
import { BLANK_VIEW, type Show } from "./view";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_PAGES = 5;

/** Where a photo came from, so "Take again" opens the same thing. */
export type PhotoSource = "camera" | "files";

export type Photo = { file: File; source: PhotoSource; conversationId?: string | null };

function refusal(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) return TEXT.app.tooLarge;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) && file.type !== "application/pdf") return TEXT.app.unsupportedFile;
  return null;
}

type Needs = {
  /** Who is signed in. */
  account: string | null;
  language: Language;
  show: Show;
  setScan: Dispatch<SetStateAction<api.Scan | null>>;
  generationRef: RefObject<number>;
  onStart: () => void;
};

/** The copy the device keeps of what is sent. The one before is left behind. */
function usePhotoCopy(photo: Photo | null) {
  const sentAt = useRef(0);

  function keep(id: string, file: File) {
    sentAt.current = Date.now();
    // Not waited for: the reading does not depend on it.
    void keepPhoto(id, file, sentAt.current);
  }

  /** For a refused or failed one that is being read after all. After a reload the file is gone. */
  function keepAgain(id: string) {
    if (photo) void keepPhoto(id, photo.file, sentAt.current);
  }

  return { keep, keepAgain };
}

export function useUpload({ account, language, show, setScan, generationRef, onStart }: Needs) {
  const [uploading, setUploading] = useState(false);
  // It is not sent until the patient says so.
  const [photos, setPhotos] = useState<Photo[]>([]);
  const photo: Photo | null = photos.length > 0 ? photos[0] : null;
  const copy = usePhotoCopy(photo);

  /** Keeps a chosen file to be checked. False when it cannot be read. */
  function choose(file: File, source: PhotoSource, targetConversationId?: string | null): boolean {
    const refused = refusal(file);
    show({ error: refused });
    if (refused) return false;
    setPhotos([{ file, source, conversationId: targetConversationId ?? null }]);
    return true;
  }

  /** Appends an additional page up to 5 total. */
  function addPage(file: File, source: PhotoSource, targetConversationId?: string | null): boolean {
    const refused = refusal(file);
    show({ error: refused });
    if (refused) return false;
    setPhotos((prev) => {
      if (prev.length >= MAX_PAGES) return prev;
      return [...prev, { file, source, conversationId: targetConversationId ?? prev[0]?.conversationId ?? null }];
    });
    return true;
  }

  function removePage(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function upload(files: File | File[], targetConversationId?: string | null) {
    // The photo stays chosen, to be sent once there is a connection.
    if (stoppedOffline()) return;
    // A new file replaces whatever was on screen.
    generationRef.current += 1;
    const asked = generationRef.current;
    const sentAt = Date.now();
    const joinConversationId = targetConversationId?.trim() || null;
    if (!joinConversationId) api.forgetConversationId();
    setScan(null);
    show(BLANK_VIEW);
    setUploading(true);
    onStart();
    try {
      // First what is to be deleted, or the same paper would be found in what is about to go.
      await flushDeletes(account);
      if (generationRef.current !== asked) return;
      const next = await api.uploadScan(files, language, joinConversationId);
      const isGoing = await whatIsGoing(account);
      if (generationRef.current !== asked) {
        // Everything was deleted while it was on its way, so it goes too.
        if (deletedEverythingSince(sentAt)) void deleteFromServer(account, next);
        return;
      }
      if (next.duplicate && isGoing(next)) throw new Error("earlier_scan_not_deleted");
      if (next.duplicate) {
        show({ duplicateNotice: TEXT.scan.duplicateToast });
        if (next.conversationId && next.duplicateStatus === "ready" && typeof window !== "undefined") {
          window.location.assign(`/conversations/${encodeURIComponent(next.conversationId)}?duplicate=1`);
          setUploading(false);
          return;
        }
      }
      api.saveScan(next);
      const primaryFile = Array.isArray(files) ? files[0] : files;
      if (primaryFile) copy.keep(next.id, primaryFile);
      setScan(next);
      show({
        status: next.duplicate && next.duplicateStatus === "ready" ? "ready" : "uploaded",
        ...(next.duplicate ? { duplicateNotice: TEXT.scan.duplicateToast } : {}),
      });
    } catch {
      if (generationRef.current !== asked) return;
      show({ uploadFailed: true });
    }
    setUploading(false);
  }

  /** Nothing is being sent or waiting to be. */
  function dropPhoto() {
    setUploading(false);
    setPhotos([]);
  }

  return { uploading, photo, photos, choose, addPage, removePage, upload, keepPhotoAgain: copy.keepAgain, dropPhoto };
}
