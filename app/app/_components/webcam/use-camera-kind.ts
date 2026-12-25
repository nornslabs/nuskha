"use client";

import { useEffect, useState } from "react";

/**
 * How a photo is taken here. A phone or a tablet opens its own camera from the
 * file input. A computer ignores that, so it uses its webcam, if it has one (R8.8).
 */
export type CameraKind = "device" | "webcam" | "none";

/** A mouse or trackpad that hovers. A touch screen says otherwise, however wide it is. */
const COMPUTER = "(hover: hover) and (pointer: fine)";

export function useCameraKind(): CameraKind {
  // A webcam is taken to be there until the browser says, so the button does not jump in.
  const [kind, setKind] = useState<CameraKind>(() =>
    typeof window !== "undefined" && window.matchMedia(COMPUTER).matches ? "webcam" : "device",
  );

  useEffect(() => {
    if (!window.matchMedia(COMPUTER).matches) return;
    const media = navigator.mediaDevices;
    let active = true;
    async function read() {
      let found = false;
      try {
        // Listing needs no permission: a camera shows up, only without its name.
        found = (await media.enumerateDevices()).some((device) => device.kind === "videoinput");
      } catch (error) {
        console.warn("Cameras not listed:", error);
        // A browser that cannot list cameras cannot open one either.
      }
      if (active) setKind(found ? "webcam" : "none");
    }
    void read();
    // Plugged in or pulled out.
    media?.addEventListener("devicechange", read);
    return () => {
      active = false;
      media?.removeEventListener("devicechange", read);
    };
  }, []);

  return kind;
}
