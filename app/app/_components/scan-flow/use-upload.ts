// The chosen file, from the choosing to the server having it.
import { useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { keepPhoto } from "../../_photo/keep-photo";
import { stoppedOffline } from "../../_nav/navigation";
import * as api from "../scan-api";
import { BLANK_VIEW, type Show } from "./view";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Where a photo came from, so "Take again" opens the same thing. */
export type PhotoSource = "camera" | "files";

export type Photo = { file: File; source: PhotoSource };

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

export function useUpload({ language, show, setScan, generationRef, onStart }: Needs) {
  const [uploading, setUploading] = useState(false);
  // It is not sent until the patient says so.
  const [photo, setPhoto] = useState<Photo | null>(null);

  /** Keeps a chosen file to be checked. False when it cannot be read. */
  function choose(file: File, source: PhotoSource): boolean {
    const refused = refusal(file);
    show({ error: refused });
    if (refused) return false;
    setPhoto({ file, source });
    return true;
  }

  async function upload(file: File) {
    // The photo stays chosen, to be sent once there is a connection.
    if (stoppedOffline()) return;
    // A new file replaces whatever was on screen.
    generationRef.current += 1;
    const asked = generationRef.current;
    setScan(null);
    show(BLANK_VIEW);
    setUploading(true);
    onStart();
    try {
      const next = await api.uploadScan(file, language);
      if (generationRef.current !== asked) return;
      api.saveScan(next);
      // Not waited for: the reading does not depend on it.
      void keepPhoto(next.id, file);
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

  return { uploading, photo, choose, upload, dropPhoto };
}
