"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppText } from "@/lib/text/locale";
import { useText } from "../use-text";

type ActivityItem = { id: string; label: string; createdAt?: string };

type CareActivityData = {
  reminderTimes: string[];
  refills: Array<{ id: string; medicine: string; createdAt: string }>;
  appointments: Array<{ id: string; item: string; appointmentDate: string; createdAt: string }>;
  sideEffects: Array<{ id: string; medicine: string; symptom: string; createdAt: string }>;
  readings: Array<{ id: string; kind: string; value: string; takenAt: string }>;
};

function formatTime12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? "pm" : "am";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function buildItems(data: CareActivityData, t: AppText): ActivityItem[] {
  const items: ActivityItem[] = [];
  if (data.reminderTimes.length > 0) {
    items.push({
      id: "reminders",
      label: t.chat.activityReminder(data.reminderTimes.map(formatTime12).join(", ")),
    });
  }
  const dated: ActivityItem[] = [
    ...data.refills.map((r) => ({ id: `refill-${r.id}`, label: t.chat.activityRefill(r.medicine), createdAt: r.createdAt })),
    ...data.readings.map((r) => ({ id: `reading-${r.id}`, label: t.chat.activityReading(r.kind, r.value), createdAt: r.takenAt })),
    ...data.appointments.map((a) => ({
      id: `appt-${a.id}`,
      label: t.chat.activityAppointment(a.item, a.appointmentDate),
      createdAt: a.createdAt,
    })),
    ...data.sideEffects.map((s) => ({
      id: `se-${s.id}`,
      label: t.chat.activitySideEffect(s.medicine, s.symptom),
      createdAt: s.createdAt,
    })),
  ].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  return [...items, ...dated];
}

export function CareActivityCard({ scanId }: { scanId: string }) {
  const t = useText();
  const [data, setData] = useState<CareActivityData | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/scan/${encodeURIComponent(scanId)}/activity`, { cache: "no-store" });
      if (!res.ok) return;
      setData((await res.json()) as CareActivityData);
    } catch {
      // Ignore transient network errors; keep showing last loaded items.
    } finally {
      setLoading(false);
    }
  }, [scanId]);

  useEffect(() => {
    let cancelled = false;
    const fetchInitial = async () => {
      try {
        const res = await fetch(`/api/scan/${encodeURIComponent(scanId)}/activity`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as CareActivityData;
        if (!cancelled) setData(json);
      } catch {
        // Ignore transient network errors; keep showing last loaded items.
      }
    };
    void fetchInitial();
    const onFocus = () => void load();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [load, scanId]);

  const items = data ? buildItems(data, t) : [];
  if (!items.length) return null;

  return (
    <section className="mx-4 mt-2 rounded-2xl border border-hairline bg-card px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-label font-semibold text-ink">
            {t.chat.activityHeading(items.length)}
          </p>
          {!open && <p className="text-label truncate text-ink-secondary">{items[0].label}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="text-label inline-flex h-8 items-center rounded-full border border-line bg-page px-3 font-semibold text-ink transition hover:bg-tint disabled:opacity-60"
          >
            {t.chat.activityRefresh}
          </button>
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            className="text-label inline-flex h-8 items-center rounded-full border border-line bg-page px-3 font-semibold text-ink transition hover:bg-tint"
          >
            {open ? t.chat.callsHide : t.chat.callsShow}
          </button>
        </div>
      </div>

      {open && (
        <ul className="mt-2 flex flex-col divide-y divide-hairline border-t border-hairline pt-1">
          {items.map((item) => (
            <li key={item.id} className="text-label py-1.5 text-ink">
              {item.label}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
