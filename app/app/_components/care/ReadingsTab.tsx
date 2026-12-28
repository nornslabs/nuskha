"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/design/Button";
import { SegmentedSwitch } from "@/components/design/SegmentedSwitch";
import { useText } from "../use-text";
import type { CareReading } from "./types";

type TrendPoint = { label: string; primary: number; secondary?: number };

function TrendChart({ points, emptyText, title, latestLabel }: {
  points: TrendPoint[];
  emptyText: string;
  title: string;
  latestLabel?: string;
}) {
  if (points.length === 0) {
    return (
      <section className="rounded-3xl border border-hairline bg-card p-4">
        <h2 className="text-medicine font-semibold">{title}</h2>
        <p className="mt-1 text-label text-ink-secondary">{emptyText}</p>
      </section>
    );
  }

  const values = points.flatMap((p) => (p.secondary !== undefined ? [p.primary, p.secondary] : [p.primary]));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(10, maxVal - minVal);
  const width = 320;
  const height = 100;
  const padX = 16;
  const padY = 14;

  const toX = (i: number) =>
    points.length === 1 ? width / 2 : padX + (i / (points.length - 1)) * (width - padX * 2);
  const toY = (v: number) => height - padY - ((v - minVal) / span) * (height - padY * 2);

  const primaryLine = points.map((p, i) => `${toX(i)},${toY(p.primary)}`).join(" ");
  const hasSecondary = points.some((p) => p.secondary !== undefined);
  const secondaryLine = hasSecondary
    ? points
        .filter((p) => p.secondary !== undefined)
        .map((p, i) => `${toX(i)},${toY(p.secondary as number)}`)
        .join(" ")
    : null;

  return (
    <section className="rounded-3xl border border-hairline bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-medicine font-semibold">{title}</h2>
        {latestLabel && <span className="text-label font-medium text-coral-text">{latestLabel}</span>}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-3 h-28 w-full overflow-visible"
        role="img"
        aria-label={title}
      >
        <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="currentColor" className="text-hairline" strokeDasharray="3 3" />
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="currentColor" className="text-hairline" />
        {points.length > 1 && (
          <polyline fill="none" stroke="var(--coral)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={primaryLine} />
        )}
        {secondaryLine && points.length > 1 && (
          <polyline
            fill="none"
            stroke="currentColor"
            className="text-ink-secondary"
            strokeWidth="2"
            strokeDasharray="4 3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={secondaryLine}
          />
        )}
        {points.map((p, i) => (
          <g key={`${p.label}-${i}`}>
            <circle cx={toX(i)} cy={toY(p.primary)} r="4" fill="var(--coral)" />
            {p.secondary !== undefined && (
              <circle cx={toX(i)} cy={toY(p.secondary)} r="3.5" fill="currentColor" className="text-ink-secondary" />
            )}
          </g>
        ))}
      </svg>
    </section>
  );
}

function parseBp(value: string): { sys: number; dia: number } | null {
  const match = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(value.trim());
  if (!match) return null;
  return { sys: Number(match[1]), dia: Number(match[2]) };
}

function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date);
}

type ReadingsTabProps = {
  isSignedIn: boolean;
  readings: readonly CareReading[];
  onSaved: () => void;
};

export function ReadingsTab({ isSignedIn, readings, onSaved }: ReadingsTabProps) {
  const t = useText();
  const words = t.care.readings;
  const [kind, setKind] = useState<"bp" | "sugar">("bp");
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error" | "invalid">("idle");

  const bpPoints = useMemo<TrendPoint[]>(() => {
    return [...readings]
      .filter((r) => r.kind === "bp")
      .sort((a, b) => a.takenAt.localeCompare(b.takenAt))
      .map((r): TrendPoint | null => {
        const parsed = parseBp(r.value);
        if (!parsed) return null;
        return { label: formatDateShort(r.takenAt), primary: parsed.sys, secondary: parsed.dia };
      })
      .filter((p): p is TrendPoint => p !== null);
  }, [readings]);

  const sugarPoints = useMemo<TrendPoint[]>(() => {
    return [...readings]
      .filter((r) => r.kind === "sugar")
      .sort((a, b) => a.takenAt.localeCompare(b.takenAt))
      .map((r): TrendPoint | null => {
        const num = Number(r.value);
        if (!Number.isFinite(num)) return null;
        return { label: formatDateShort(r.takenAt), primary: num };
      })
      .filter((p): p is TrendPoint => p !== null);
  }, [readings]);

  const latestBp = readings.find((r) => r.kind === "bp")?.value;
  const latestSugar = readings.find((r) => r.kind === "sugar")?.value;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = value.trim();
    const valid = kind === "bp" ? /^\d{2,3}\s*\/\s*\d{2,3}$/.test(trimmed) : /^\d{2,3}(\.\d{1,2})?$/.test(trimmed);
    if (!valid) {
      setStatus("invalid");
      return;
    }
    setSaving(true);
    setStatus("idle");
    try {
      const res = await fetch("/api/care/readings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, value: trimmed }),
      });
      if (!res.ok) {
        setStatus("error");
        return;
      }
      setValue("");
      setStatus("saved");
      onSaved();
    } catch {
      setStatus("error");
    } finally {
      setSaving(false);
    }
  }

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
      <TrendChart
        title={words.bpTitle}
        points={bpPoints}
        emptyText={words.noBp}
        latestLabel={latestBp ? words.latest(latestBp) : undefined}
      />
      <TrendChart
        title={words.sugarTitle}
        points={sugarPoints}
        emptyText={words.noSugar}
        latestLabel={latestSugar ? words.latest(latestSugar) : undefined}
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-3xl border border-hairline bg-card p-4">
        <h2 className="text-medicine font-semibold">{words.addHeading}</h2>
        <SegmentedSwitch
          label={words.kindLabel}
          options={[
            { value: "bp", label: words.kindBp },
            { value: "sugar", label: words.kindSugar },
          ]}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setStatus("idle");
          }}
        />
        <label className="flex flex-col gap-1">
          <span className="text-label text-ink-secondary">{words.valueLabel}</span>
          <input
            type="text"
            inputMode={kind === "bp" ? "text" : "decimal"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={kind === "bp" ? words.bpPlaceholder : words.sugarPlaceholder}
            className="min-h-12 rounded-2xl border border-hairline bg-page px-4 text-body text-ink outline-none focus:border-ink"
          />
        </label>
        {status === "invalid" && <p className="text-label text-coral-text">{words.invalidValue}</p>}
        {status === "error" && <p className="text-label text-coral-text">{words.saveFailed}</p>}
        {status === "saved" && <p className="text-label text-ink-secondary">{words.saved}</p>}
        <Button type="submit" disabled={saving}>
          {saving ? words.saving : words.save}
        </Button>
      </form>

      {readings.length > 0 && (
        <section className="rounded-3xl border border-hairline bg-card p-4">
          <h2 className="text-medicine font-semibold">{words.historyHeading}</h2>
          <ul className="mt-2 divide-y divide-hairline">
            {readings.slice(0, 10).map((item) => {
              const kindText = item.kind === "bp" ? words.kindBp : words.kindSugar;
              return (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="text-body text-ink">
                    {kindText}
                    {" "}
                    <strong>{item.value}</strong>
                  </span>
                  <span className="text-label text-ink-secondary">{formatDateShort(item.takenAt)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
