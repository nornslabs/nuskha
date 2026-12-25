"use client";

// The patient's own paper at the head of the panel, for as long as a copy is kept (R8.3).
import { useEffect, useState } from "react";
import { onPhotoChange, readPhoto } from "@/lib/saved/photo-store";
import { TEXT } from "@/lib/text";

/** The kept picture's address, "deleted" once removed for age, or null when there is none. */
function usePhotoCopy(id: string): string | null {
  const [copy, setCopy] = useState<{ id: string; shown: string } | null>(null);

  useEffect(() => {
    let url: string | null = null;
    let latest = 0;
    async function load() {
      const asked = ++latest;
      const kept = await readPhoto(id);
      // A later read, or leaving, has taken over.
      if (asked !== latest) return;
      if (url) URL.revokeObjectURL(url);
      url = kept?.image ? URL.createObjectURL(kept.image) : null;
      setCopy(kept && { id, shown: url ?? "deleted" });
    }
    void load();
    const stop = onPhotoChange(() => void load());
    return () => {
      latest += 1;
      stop();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  return copy?.id === id ? copy.shown : null;
}

export function PanelPhoto({ id }: { id: string }) {
  const copy = usePhotoCopy(id);
  if (!copy) return null;

  return (
    <div className="shrink-0 overflow-hidden rounded-2xl border border-hairline bg-card">
      {copy === "deleted" ? (
        <p className="px-4 py-6 text-center text-label text-ink-secondary">{TEXT.panel.photoDeleted}</p>
      ) : (
        // A picture held on the device, which next/image cannot fetch or resize.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={copy} alt={TEXT.checkPhoto.photo} className="max-h-72 w-full object-contain" />
      )}
    </div>
  );
}
