"use client";

import { useEffect } from "react";
import { showOffline } from "../_nav/navigation";

/** Says so when the connection is lost. Opening the app without one is phase 8's. */
export function useOfflineScreen() {
  useEffect(() => {
    window.addEventListener("offline", showOffline);
    return () => window.removeEventListener("offline", showOffline);
  }, []);
}
