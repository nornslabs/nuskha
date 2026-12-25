"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/design/Button";
import { buildGoogleCalendarTemplateUrl } from "@/lib/calendar/google";
import type { Medicine } from "@/lib/records";
import { buildDoseTimeline } from "@/lib/schedule/timeline";
import { TEXT } from "@/lib/text";
import type { Scan } from "../scan-api";

export function GoogleCalendarTool({ medicines, scan }: { medicines: readonly Medicine[]; scan?: Scan | null }) {
  const timeline = buildDoseTimeline(medicines);
  const [calendarState, setCalendarState] = useState<{ oauthConfigured: boolean; connected: boolean }>({
    oauthConfigured: false,
    connected: false,
  });
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!scan || timeline.slots.length === 0) return;
    let active = true;
    void fetch("/api/calendar/google/sync")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { oauthConfigured?: boolean; connected?: boolean } | null) => {
        if (active && data) {
          setCalendarState({
            oauthConfigured: Boolean(data.oauthConfigured),
            connected: Boolean(data.connected),
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scan, timeline.slots.length]);

  if (!scan || timeline.slots.length === 0 || !calendarState.oauthConfigured) {
    return null;
  }

  async function syncAllToGoogleCalendar() {
    if (!scan) return;
    setSyncing(true);
    setSyncNote(null);
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const res = await fetch("/api/calendar/google/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-prescription-secret": scan.secret,
        },
        body: JSON.stringify({ scanId: scan.id, timeZone }),
      });
      if (!res.ok) {
        setSyncNote("Could not sync with Google Calendar just now.");
        return;
      }
      const data = (await res.json()) as { createdCount: number };
      setSyncNote(`Added ${data.createdCount} daily reminder${data.createdCount === 1 ? "" : "s"} to Google Calendar.`);
    } catch {
      setSyncNote("Could not sync with Google Calendar just now.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {calendarState.connected ? (
        <Button variant="white" className="w-full" disabled={syncing} onClick={() => void syncAllToGoogleCalendar()}>
          {syncing ? TEXT.medicines.calendarSyncing : TEXT.medicines.calendarSyncAll}
        </Button>
      ) : (
        <a
          href="/api/calendar/google/auth?returnTo=/app"
          className="flex min-h-13 w-full items-center justify-center rounded-full bg-card px-6 py-2 text-body font-medium text-ink shadow-sm hover:bg-tint"
        >
          {TEXT.medicines.calendarConnect}
        </a>
      )}
      {syncNote && <p role="status" className="text-label text-ink-secondary">{syncNote}</p>}
    </div>
  );
}

type NextDoseCardProps = {
  medicines: readonly Medicine[];
  /** A ready-made result: its medicines go in nobody's calendar. */
  demo?: boolean;
};

export function NextDoseCard({ medicines, demo = false }: NextDoseCardProps) {
  const timeline = buildDoseTimeline(medicines);

  if (!timeline.nextDose && timeline.confirmFirst.length === 0 && timeline.asNeeded.length === 0) {
    return null;
  }

  return (
    <section aria-label="Dose timeline" className="rounded-2xl border border-line bg-card p-3.5 text-ink">
      {timeline.nextDose && (
        <p className="text-body font-medium">{timeline.nextDose.summary}</p>
      )}
      {timeline.slots.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {timeline.slots.map((slot) => (
            <li key={slot.time24} className="text-label flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1">
              <span>{slot.timeLabel}: {slot.items.map((item) => item.medicineName).join(", ")}</span>
              {!demo && (
                <a
                  href={buildGoogleCalendarTemplateUrl(slot)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                  title={`Add ${slot.timeLabel} dose to Google Calendar`}
                >
                  Add to Google Calendar
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      {timeline.asNeeded.length > 0 && (
        <p className="text-label mt-2 text-ink-secondary">
          Only when needed: {timeline.asNeeded.join(", ")}
        </p>
      )}
      {timeline.confirmFirst.length > 0 && (
        <p className="text-label mt-2 text-warning">
          Confirm with pharmacist before scheduling: {timeline.confirmFirst.join(", ")}
        </p>
      )}
    </section>
  );
}
