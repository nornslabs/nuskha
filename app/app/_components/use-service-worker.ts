import { useEffect } from "react";

/** Keeps the app on the device, to open with no connection (public/sw.js). */
export function useServiceWorker() {
  useEffect(() => {
    // A development server's files change under the same names, so they are not kept.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/app", updateViaCache: "none" })
      // The app still works with a connection.
      .catch((error) => console.warn("Offline opening is not available:", error));
  }, []);
}
