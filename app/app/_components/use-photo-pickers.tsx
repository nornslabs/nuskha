"use client";

import { useRef, type ChangeEvent, type ReactNode } from "react";
import { showPhoto } from "../_nav/navigation";
import { useApp } from "./app-context";
import { useCameraRefused } from "./use-camera-refused";
import type { PhotoSource } from "./use-scan-flow";

const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const FILE_TYPES = `${PHOTO_TYPES},application/pdf,.jpg,.jpeg,.png,.webp,.pdf`;

export type PhotoPickers = {
  /** Opens the camera, or says it is off (R3.8). */
  takePhoto: () => void;
  /** Opens the camera even when it was reported off. */
  openCamera: () => void;
  upload: () => void;
  /** The hidden file inputs, to be rendered by the screen. */
  inputs: ReactNode;
};

/** The camera and the file chooser. A chosen file goes to Check the photo. */
export function usePhotoPickers(): PhotoPickers {
  const { flow } = useApp();
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const refused = useCameraRefused();
  const openCamera = () => camera.current?.click();

  function picked(source: PhotoSource) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      // Emptied, so choosing the same file again is still noticed.
      event.currentTarget.value = "";
      if (file && flow.choose(file, source)) showPhoto();
    };
  }

  return {
    takePhoto: () => (refused ? showPhoto("camera-refused") : openCamera()),
    openCamera,
    upload: () => files.current?.click(),
    inputs: (
      <>
        <input ref={camera} type="file" accept={PHOTO_TYPES} capture="environment" onChange={picked("camera")} hidden />
        <input ref={files} type="file" accept={FILE_TYPES} onChange={picked("files")} hidden />
      </>
    ),
  };
}
