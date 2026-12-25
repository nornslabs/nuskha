"use client";

import { useEffect, useEffectEvent } from "react";

const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") === true;

/**
 * While `active`, a file dropped anywhere on the app goes to `onFile`. Listens on
 * the document, so it is asked before the guard on the window (useBlockFileDrops).
 */
export function useFileDrop(active: boolean, onFile: (file: File) => void) {
  const take = useEffectEvent(onFile);

  useEffect(() => {
    if (!active) return;
    function over(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer!.dropEffect = "copy";
    }
    function drop(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      const file = event.dataTransfer!.files[0];
      if (file) take(file);
    }
    document.addEventListener("dragover", over);
    document.addEventListener("drop", drop);
    return () => {
      document.removeEventListener("dragover", over);
      document.removeEventListener("drop", drop);
    };
  }, [active]);
}

/** A dropped file nothing takes is refused, so the browser does not open it in place of the app. */
export function useBlockFileDrops() {
  useEffect(() => {
    function refuse(event: DragEvent) {
      if (!hasFiles(event) || event.defaultPrevented) return;
      event.preventDefault();
      event.dataTransfer!.dropEffect = "none";
    }
    window.addEventListener("dragover", refuse);
    window.addEventListener("drop", refuse);
    return () => {
      window.removeEventListener("dragover", refuse);
      window.removeEventListener("drop", refuse);
    };
  }, []);
}
