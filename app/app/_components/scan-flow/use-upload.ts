// The chosen file, from the choosing to the server having it.
import { useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { dropPhotoCopy, keepPhoto } from "../../_photo/keep-photo";
import { stoppedOffline } from "../../_nav/navigation";
import * as api from "../scan-api";
import { BLANK_VIEW, type Show } from "./view";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Where a photo came from, so "Take again" opens the same thing. */
export type PhotoSource = "camera" | "files";

export type Photo = { file: File; source: PhotoSource; conversationId?: string | null };

function refusal(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) return TEXT.app.tooLarge;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) && file.type !== "application/pdf") return TEXT.app.unsupportedFile;
  return null;
}

type Needs = {
  language: Language;
  show: Show;
  setScan: Dispatch<SetStateAction<api.Scan | null>>;
  generationRef: RefObject<number>;
  onStart: () => void;
};

/** The copy the device keeps of what is sent. The one before is left behind. */
function usePhotoCopy(photo: Photo | null) {
  // The 24 hours a copy is kept run from the sending, however often it is made.
  const sentAt = useRef(0);

  function dropLeft() {
    const left = api.savedScan();
    if (left) void dropPhotoCopy(left.id);
  }

  function keep(id: string, file: File) {
    sentAt.current = Date.now();
    // Not waited for: the reading does not depend on it.
    void keepPhoto(id, file, sentAt.current);
  }

  /** For a refused or failed one that is being read after all. After a reload the file is gone. */
  function keepAgain(id: string) {
    if (photo) void keepPhoto(id, photo.file, sentAt.current);
  }

  return { dropLeft, keep, keepAgain };
}

export function useUpload({ language, show, setScan, generationRef, onStart }: Needs) {
  const [uploading, setUploading] = useState(false);
  // It is not sent until the patient says so.
  const [photo, setPhoto] = useState<Photo | null>(null);
  const copy = usePhotoCopy(photo);

  /** Keeps a chosen file to be checked. False when it cannot be read. */
  function choose(file: File, source: PhotoSource, targetConversationId?: string | null): boolean {
    const refused = refusal(file);
    show({ error: refused });
    if (refused) return false;
    setPhoto({ file, source, conversationId: targetConversationId ?? null });
    return true;
  }

  async function upload(file: File, targetConversationId?: string | null) {
    // The photo stays chosen, to be sent once there is a connection.
    if (stoppedOffline()) return;
    // A new file replaces whatever was on screen.
    generationRef.current += 1;
    const asked = generationRef.current;
    const joinConversationId = targetConversationId?.trim() || null;
    copy.dropLeft();
    if (!joinConversationId) api.forgetConversationId();
    setScan(null);
    show(BLANK_VIEW);
    setUploading(true);
    onStart();
    try {
      const next = await api.uploadScan(file, language, joinConversationId);
      if (generationRef.current !== asked) return;
      api.saveScan(next);
      copy.keep(next.id, file);
      setScan(next);
      show({ status: "uploaded" });
    } catch {
      if (generationRef.current !== asked) return;
      show({ uploadFailed: true });
    }
    setUploading(false);
  }

  /** Nothing is being sent or waiting to be. */
  function dropPhoto() {
    setUploading(false);
    setPhoto(null);
  }

  return { uploading, photo, choose, upload, keepPhotoAgain: copy.keepAgain, dropPhoto };
}
