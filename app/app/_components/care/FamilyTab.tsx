"use client";

import Link from "next/link";
import { Button } from "@/components/design/Button";
import { useText } from "../use-text";
import type { CareOverview } from "./types";

function formatTime12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? "pm" : "am";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    date,
  );
}

type FamilyTabProps = {
  isSignedIn: boolean;
  data: CareOverview | null;
  loading: boolean;
  error: boolean;
  onRefresh: () => void;
};

export function FamilyTab({ isSignedIn, data, loading, error, onRefresh }: FamilyTabProps) {
  const t = useText();
  const words = t.care.family;

  if (!isSignedIn) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-3xl border border-hairline bg-card p-6 text-center">
        <p className="text-body text-ink-secondary">{words.signInPrompt}</p>
        <Link href="/login?next=/app" className="rounded-full bg-ink px-5 py-2.5 text-label text-page">
          {t.auth.signIn}
        </Link>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-label text-ink-secondary">{words.privacyNote}</p>
        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full border border-hairline bg-card px-3 text-label font-semibold text-ink hover:bg-tint disabled:opacity-60"
        >
          {words.refresh}
        </button>
      </div>

      {loading && !data && (
        <p className="rounded-3xl border border-hairline bg-card p-4 text-body text-ink-secondary">{words.loading}</p>
      )}
      {error && (
        <section className="flex flex-col gap-2 rounded-3xl border border-hairline bg-card p-4">
          <p className="text-body text-coral-text">{words.loadFailed}</p>
          <Button variant="tint" onClick={onRefresh}>{words.refresh}</Button>
        </section>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-2.5 tablet:grid-cols-4">
            <div className="rounded-3xl border border-hairline bg-card p-4">
              <p className="text-screen">{data.reminderTimes.length}</p>
              <p className="text-label text-ink-secondary">{words.stats.reminders}</p>
            </div>
            <div className="rounded-3xl border border-hairline bg-card p-4">
              <p className="text-screen">{data.calls.length}</p>
              <p className="text-label text-ink-secondary">{words.stats.calls}</p>
            </div>
            <div className="rounded-3xl border border-hairline bg-card p-4">
              <p className="text-screen">{data.sideEffects.length}</p>
              <p className="text-label text-ink-secondary">{words.stats.sideEffects}</p>
            </div>
            <div className="rounded-3xl border border-hairline bg-card p-4">
              <p className="text-screen">{data.refills.length}</p>
              <p className="text-label text-ink-secondary">{words.stats.refills}</p>
            </div>
          </div>

          <section className="rounded-3xl border border-hairline bg-card p-4">
            <h2 className="text-medicine font-semibold">{words.remindersHeading}</h2>
            {data.reminderTimes.length === 0 ? (
              <p className="mt-1 text-label text-ink-secondary">{words.noReminders}</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {data.reminderTimes.map((time) => (
                  <span key={time} className="rounded-full bg-tint px-3 py-1 text-label font-medium text-coral-text">
                    {formatTime12(time)}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-3xl border border-hairline bg-card p-4">
            <h2 className="text-medicine font-semibold">{words.recentCalls}</h2>
            {data.calls.length === 0 ? (
              <p className="mt-1 text-label text-ink-secondary">{words.noCalls}</p>
            ) : (
              <ul className="mt-2 divide-y divide-hairline">
                {data.calls.map((call) => (
                  <li key={call.attemptId} className="flex flex-col gap-1 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-body font-medium text-ink">
                        {call.kind === "family" ? words.familyCall : words.patientCall}
                        {call.person ? ` · ${call.person}` : ""}
                      </span>
                      <span className="rounded-full bg-page px-2.5 py-0.5 text-label text-ink-secondary">
                        {call.kind === "family"
                          ? call.familyAcknowledged
                            ? words.acknowledged
                            : words.waitingAck
                          : call.status}
                      </span>
                    </div>
                    <p className="text-label text-ink-secondary">{formatDateShort(call.createdAt)}</p>
                    {call.summary && <p className="text-label text-ink">{call.summary}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-3xl border border-hairline bg-card p-4">
            <h2 className="text-medicine font-semibold">{words.sideEffectsHeading}</h2>
            {data.sideEffects.length === 0 ? (
              <p className="mt-1 text-label text-ink-secondary">{words.noSideEffects}</p>
            ) : (
              <ul className="mt-2 divide-y divide-hairline">
                {data.sideEffects.map((item) => {
                  const detail = [item.symptom, formatDateShort(item.createdAt)].join(" · ");
                  return (
                    <li key={item.id} className="py-2">
                      <p className="text-body font-medium text-ink">{item.medicine}</p>
                      <p className="text-label text-ink-secondary">{detail}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-3xl border border-hairline bg-card p-4">
            <h2 className="text-medicine font-semibold">{words.refillsHeading}</h2>
            {data.refills.length === 0 ? (
              <p className="mt-1 text-label text-ink-secondary">{words.noRefills}</p>
            ) : (
              <ul className="mt-2 divide-y divide-hairline">
                {data.refills.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-body text-ink">{item.medicine}</span>
                    <span className="text-label text-ink-secondary">{item.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-3xl border border-hairline bg-card p-4">
            <h2 className="text-medicine font-semibold">{words.appointmentsHeading}</h2>
            {data.appointments.length === 0 ? (
              <p className="mt-1 text-label text-ink-secondary">{words.noAppointments}</p>
            ) : (
              <ul className="mt-2 divide-y divide-hairline">
                {data.appointments.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-body text-ink">{item.item}</span>
                    <span className="text-label text-ink-secondary">{item.appointmentDate}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
