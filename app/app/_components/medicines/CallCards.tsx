"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { PLAY, STOP } from "@/components/design/icons";
import { TEXT } from "@/lib/text";

type CallCardData = {
  attemptId: string;
  kind: string;
  status: string;
  duration: number | null;
  hasTranscript: boolean;
  summary: string | null;
  summaryGeneratedAt: string | null;
  createdAt: string;
  audio?: string | null;
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function formatDuration(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function CallRow({ call, onUpdated }: { call: CallCardData; onUpdated: (next: CallCardData) => void }) {
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canSummarise = call.status !== "no_answer" && call.hasTranscript;
  const kindLabel = call.kind === "family" ? TEXT.chat.callFamily : TEXT.chat.callPatient;
  const durationLabel = formatDuration(call.duration);

  async function handleSummarise() {
    if (!canSummarise || loading) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/calls/${encodeURIComponent(call.attemptId)}/summary`, {
        method: "POST",
      });
      if (response.ok) {
        const data = (await response.json()) as {
          ok: boolean;
          summary?: string;
          generatedAt?: string;
          audio?: string | null;
        };
        if (data.ok && data.summary) {
          onUpdated({
            ...call,
            summary: data.summary,
            summaryGeneratedAt: data.generatedAt ?? new Date().toISOString(),
            audio: data.audio ?? null,
          });
          setExpanded(true);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlaying(false);
    setExpanded(false);
  }

  function togglePlay() {
    if (!call.audio) return;
    if (playing && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
      return;
    }
    const next = new Audio(call.audio);
    next.onended = () => setPlaying(false);
    next.onerror = () => setPlaying(false);
    audioRef.current = next;
    setPlaying(true);
    void next.play().catch(() => setPlaying(false));
  }

  return (
    <div className="flex flex-col gap-2 py-2.5 first:pt-1 last:pb-1">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-label font-semibold text-ink">{kindLabel}</span>
            {durationLabel && <span className="text-label text-ink-secondary">{durationLabel}</span>}
          </div>
          <span className="text-label text-ink-secondary">{formatTime(call.createdAt)}</span>
        </div>
        {canSummarise ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleSummarise()}
            className="text-label inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line bg-page px-3 font-semibold text-ink transition hover:bg-tint disabled:opacity-60"
          >
            {loading && (
              <span
                aria-hidden="true"
                className="size-3 animate-spin rounded-full border-2 border-ink-secondary border-t-transparent"
              />
            )}
            {TEXT.chat.callSummary}
          </button>
        ) : (
          <span className="text-label shrink-0 rounded-full bg-tint px-2.5 py-1 text-ink-secondary">
            {TEXT.chat.callNotAnswered}
          </span>
        )}
      </div>

      {call.summary && expanded && (
        <div className="flex flex-col gap-2 rounded-xl bg-tint p-3">
          <div className="flex items-center justify-between gap-2">
            {call.summaryGeneratedAt && (
              <span className="text-label text-ink-secondary">{formatTime(call.summaryGeneratedAt)}</span>
            )}
            <div className="flex items-center gap-1.5">
              {call.audio && (
                <Button
                  variant="white"
                  className="min-h-8 gap-1 border border-line px-2.5 py-0.5 text-label"
                  onClick={togglePlay}
                >
                  <Icon d={playing ? STOP : PLAY} className="size-3.5" />
                  {playing ? TEXT.chat.summaryStop : TEXT.chat.summaryPlay}
                </Button>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="text-label inline-flex h-8 items-center rounded-full border border-line bg-card px-2.5 font-semibold text-ink-secondary transition hover:text-ink"
              >
                {TEXT.chat.summaryClose}
              </button>
            </div>
          </div>
          <p className="text-body text-ink">{call.summary}</p>
        </div>
      )}
    </div>
  );
}

export function CallCards({ scanId }: { scanId: string }) {
  const [calls, setCalls] = useState<CallCardData[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch(`/api/scan/${encodeURIComponent(scanId)}/calls`)
      .then((res) => (res.ok ? (res.json() as Promise<{ calls?: CallCardData[] }>) : { calls: [] }))
      .then((data) => {
        if (active && Array.isArray(data.calls)) setCalls(data.calls);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scanId]);

  if (!calls.length) return null;

  const latestTime = formatTime(calls[0].createdAt);

  return (
    <section className="mx-4 mt-2 rounded-2xl border border-hairline bg-card px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-label font-semibold text-ink">{TEXT.chat.callsHeading(calls.length)}</p>
          {latestTime && <p className="text-label text-ink-secondary">{TEXT.chat.callLatest(latestTime)}</p>}
        </div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="text-label inline-flex h-8 shrink-0 items-center rounded-full border border-line bg-page px-3 font-semibold text-ink transition hover:bg-tint"
        >
          {open ? TEXT.chat.callsHide : TEXT.chat.callsShow}
        </button>
      </div>

      {open && (
        <div className="mt-2 flex flex-col divide-y divide-hairline border-t border-hairline pt-1">
          {calls.map((call) => (
            <CallRow
              key={call.attemptId}
              call={call}
              onUpdated={(next) =>
                setCalls((prev) => prev.map((c) => (c.attemptId === next.attemptId ? next : c)))
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
