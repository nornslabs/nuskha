"use client";

import { useEffect, useState } from "react";
import { TEXT } from "@/lib/text";
import type { Scan } from "../scan-api";

type ReminderState = {
  timeOfDay: string;
  timezone: string;
  days?: number | null;
  enabled: boolean;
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

const reminderCache = new Map<string, ReminderState[]>();
const inFlight = new Map<string, Promise<ReminderState[]>>();

/** Fetches reminders once per scan and caches them so opening Tools shows them immediately. */
export function prefetchReminders(scan: Scan | null): Promise<ReminderState[]> {
  const scanId = scan?.id ?? null;
  if (!scanId) return Promise.resolve([]);
  const existing = inFlight.get(scanId);
  if (existing) return existing;

  const scanSecret = scan?.secret ?? "";
  const headers: Record<string, string> = scanSecret ? { "x-prescription-secret": scanSecret } : {};
  const request = fetch(`/api/scan/${scanId}/reminder`, { headers })
    .then((r) => (r.ok ? r.json() : null))
    .then((data: { reminders?: ReminderState[] } | null) => {
      const list = Array.isArray(data?.reminders) ? data.reminders : [];
      reminderCache.set(scanId, list);
      return list;
    })
    .catch(() => reminderCache.get(scanId) ?? [])
    .finally(() => {
      inFlight.delete(scanId);
    });

  inFlight.set(scanId, request);
  return request;
}

export function ReminderControl({ scan }: { scan: Scan | null }) {
  const scanId = scan?.id ?? null;
  const scanSecret = scan?.secret ?? "";
  const [reminders, setReminders] = useState<ReminderState[]>(() =>
    scanId ? (reminderCache.get(scanId) ?? []) : [],
  );
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!scanId) return;
    let active = true;
    const cached = reminderCache.get(scanId);
    if (cached) setReminders(cached);
    void prefetchReminders(scan).then((list) => {
      if (active) setReminders(list);
    });
    return () => {
      active = false;
    };
  }, [scan, scanId]);

  if (!scanId) return null;

  const anyEnabled = reminders.some((r) => r.enabled);
  const timesText = reminders.map((r) => formatTime12(r.timeOfDay)).join(", ");
  const days = reminders.find((r) => typeof r.days === "number")?.days ?? null;

  async function toggleAll(enabled: boolean) {
    if (!scanId) return;
    setSaving(true);
    setNote(null);
    try {
      const res = await fetch(`/api/scan/${scanId}/reminder`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          ...(scanSecret ? { "x-prescription-secret": scanSecret } : {}),
        },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) {
        setNote(TEXT.medicines.call.saveFailed);
        return;
      }
      const data = (await res.json()) as { reminders: ReminderState[] };
      if (scanId) reminderCache.set(scanId, data.reminders);
      setReminders(data.reminders);
    } catch {
      setNote(TEXT.medicines.call.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  async function triggerTestCall() {
    if (!scanId) return;
    setNote(TEXT.medicines.call.calling);
    try {
      const res = await fetch(`/api/scan/${scanId}/call`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(scanSecret ? { "x-prescription-secret": scanSecret } : {}),
        },
        body: JSON.stringify({ kind: "patient" }),
      });
      const data = (await res.json().catch(() => null)) as { disabled?: boolean } | null;
      if (data?.disabled) {
        setNote(TEXT.medicines.call.failed);
        return;
      }
      setNote(res.ok ? TEXT.medicines.call.placed : TEXT.medicines.call.failed);
    } catch {
      setNote(TEXT.medicines.call.failed);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {reminders.length > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-hairline bg-card px-4 py-3">
          <span className="text-body text-ink">
            {anyEnabled
              ? TEXT.medicines.call.reminderSet(timesText, days)
              : TEXT.medicines.call.reminderOff}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void toggleAll(!anyEnabled)}
            className="text-label text-ink-secondary shrink-0 underline"
          >
            {anyEnabled ? TEXT.medicines.call.turnOff : TEXT.medicines.call.turnOn}
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() => void triggerTestCall()}
        className="text-label text-ink-secondary self-start underline"
      >
        {TEXT.medicines.call.callNow}
      </button>
      {note && <p role="status" className="text-label">{note}</p>}
    </div>
  );
}
