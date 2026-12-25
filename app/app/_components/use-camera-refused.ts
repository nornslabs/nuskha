"use client";

import { useEffect, useState } from "react";

/**
 * True when the browser says the camera is blocked for this site. A file input
 * reports no refusal itself. False where the browser cannot be asked.
 */
export function useCameraRefused(): boolean {
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    let active = true;
    let status: PermissionStatus | undefined;
    const read = () => setRefused(status?.state === "denied");

    // Asked ahead of the tap: a file chooser only opens straight from one.
    navigator.permissions
      ?.query({ name: "camera" as PermissionName })
      .then((result) => {
        if (!active) return;
        status = result;
        status.addEventListener("change", read);
        read();
      })
      .catch(() => {
        // This browser does not know the camera permission, so the camera is tried.
      });

    return () => {
      active = false;
      status?.removeEventListener("change", read);
    };
  }, []);

  return refused;
}
