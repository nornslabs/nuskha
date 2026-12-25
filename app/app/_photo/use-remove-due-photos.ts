import { useEffect } from "react";
import { removeDuePhotos } from "@/lib/saved/photo-store";

const CHECK_EVERY_MS = 60_000;

/** Removes day-old photo copies as the app opens, while it stays open, and on coming back to it. */
export function useRemoveDuePhotos() {
  useEffect(() => {
    const remove = () => void removeDuePhotos();
    remove();
    const timer = window.setInterval(remove, CHECK_EVERY_MS);
    // A hidden page's timers are slowed or stopped.
    document.addEventListener("visibilitychange", remove);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", remove);
    };
  }, []);
}
