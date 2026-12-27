"use client";

import { useRef, type ChangeEvent, type ReactNode } from "react";
import { closeSheetThen, showPhoto, useSheet } from "../_nav/navigation";
import { useApp } from "./app-context";
import { useCameraRefused } from "./use-camera-refused";
import type { PhotoSource } from "./use-scan-flow";
import { useCameraKind } from "./webcam/use-camera-kind";
import { WebcamSheet } from "./webcam/WebcamSheet";

const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const FILE_TYPES = `${PHOTO_TYPES},application/pdf,.jpg,.jpeg,.png,.webp,.pdf`;

export type PhotoPickers = {
  /** False on a computer with no webcam, where only Upload is offered (R8.8). */
  hasCamera: boolean;
  /** The webcam view is in the way. */
  webcamOpen: boolean;
  /** Opens the camera, or says it is off (R3.8). With none, the file chooser. */
  takePhoto: () => void;
  /** Opens the camera even when it was reported off. */
  openCamera: () => void;
  upload: () => void;
  /** Takes a file from anywhere: refused with a message, or shown on Check the photo. */
  take: (file: File, source: PhotoSource) => void;
  /** The hidden file inputs and the webcam view, to be rendered by the screen. */
  inputs: ReactNode;
};

type PhotoPickerOptions = {
  /** Only set when uploading from inside an open conversation. */
  conversationId?: string | null;
  mode?: "choose" | "add";
};

/** The camera or webcam, the file chooser and dropped files. An accepted file goes to Check the photo. */
export function usePhotoPickers(options: PhotoPickerOptions = {}): PhotoPickers {
  const { flow } = useApp();
  const targetConversationId = options.conversationId ?? null;
  const mode = options.mode ?? "choose";
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const refused = useCameraRefused();
  const kind = useCameraKind();
  const webcam = useSheet("camera");
  const upload = () => files.current?.click();

  function openCamera() {
    if (kind === "webcam") webcam.show();
    else if (kind === "none") upload();
    else camera.current?.click();
  }

  function take(file: File, source: PhotoSource) {
    if (mode === "add") {
      flow.addPage(file, source, targetConversationId);
      return;
    }
    if (flow.choose(file, source, targetConversationId)) showPhoto();
  }

  function takeMany(selected: File[], source: PhotoSource) {
    const [first, ...rest] = selected.slice(0, 5);
    if (!first) return;
    if (mode === "add") {
      for (const file of selected.slice(0, 5)) flow.addPage(file, source, targetConversationId);
      return;
    }
    if (!flow.choose(first, source, targetConversationId)) return;
    for (const file of rest) flow.addPage(file, source, targetConversationId);
    showPhoto();
  }

  function picked(source: PhotoSource) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const selected = Array.from(event.currentTarget.files ?? []);
      // Emptied, so choosing the same file again is still noticed.
      event.currentTarget.value = "";
      if (selected.length > 0) takeMany(selected, source);
    };
  }

  return {
    hasCamera: kind !== "none",
    webcamOpen: webcam.open,
    takePhoto: () => (refused && kind !== "none" ? showPhoto("camera-refused") : openCamera()),
    openCamera,
    upload,
    take,
    inputs: (
      <>
        <input ref={camera} type="file" accept={PHOTO_TYPES} capture="environment" onChange={picked("camera")} hidden />
        <input ref={files} type="file" accept={FILE_TYPES} multiple onChange={picked("files")} hidden />
        <WebcamSheet
          open={webcam.open}
          onClose={webcam.close}
          onPhoto={(file) => closeSheetThen(() => take(file, "camera"))}
          onRefused={() => closeSheetThen(() => showPhoto("camera-refused"))}
        />
      </>
    ),
  };
}
