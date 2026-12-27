"use client";

import { useState } from "react";
import { Button } from "@/components/design/Button";
import { Sheet } from "@/components/design/Sheet";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import type { ScanPageSummary } from "../scan-api";

function stateDotClass(status: ScanPageSummary["status"]): string {
  if (status === "extracted") return "bg-emerald-600";
  if (status === "skipped") return "bg-ink-faded";
  if (status === "failed") return "bg-warning";
  return "bg-coral";
}

function stateLabel(status: ScanPageSummary["status"]): string {
  if (status === "extracted") return "Read";
  if (status === "skipped") return "Skipped";
  if (status === "failed") return "Failed";
  return "Reading";
}

export function PageThumbnails({
  scanId,
  pages,
  medicines,
  onRetake,
}: {
  scanId: string;
  pages: readonly ScanPageSummary[];
  medicines: readonly Medicine[];
  onRetake: () => void;
}) {
  const [selected, setSelected] = useState<ScanPageSummary | null>(null);
  if (pages.length === 0) return null;

  const pageBoxes = selected
    ? medicines.filter((m) => m.bbox && (m.pageIndex ?? 0) === selected.page_index)
    : [];

  return (
    <>
      <div aria-label="Scan pages" className="flex flex-wrap gap-2">
        {pages.map((page) => {
          const src = `/api/scan/${encodeURIComponent(scanId)}/pages/${page.page_index}/image`;
          return (
            <button
              key={page.page_index}
              type="button"
              onClick={() => setSelected(page)}
              className="relative flex flex-col items-center gap-1 rounded-xl border border-hairline bg-card p-1.5 text-label hover:border-line"
            >
              <div className="relative size-14 overflow-hidden rounded-lg bg-page">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`Page ${page.page_index + 1}`}
                  className="size-full object-cover"
                />
                <span
                  aria-label={stateLabel(page.status)}
                  className={`absolute top-1 right-1 size-2.5 rounded-full ring-2 ring-card ${stateDotClass(page.status)}`}
                />
              </div>
              <span className="text-ink-secondary">{TEXT.scan.pageLabel(page.page_index + 1)}</span>
            </button>
          );
        })}
      </div>

      <Sheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Page ${selected.page_index + 1}` : ""}
      >
        {selected && (
          <div className="flex flex-col gap-3">
            <div className="relative overflow-hidden rounded-2xl border border-hairline bg-page">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/scan/${encodeURIComponent(scanId)}/pages/${selected.page_index}/image`}
                alt={`Page ${selected.page_index + 1}`}
                className="w-full object-contain"
              />
              {pageBoxes.map((med, idx) =>
                med.bbox ? (
                  <div
                    key={idx}
                    aria-hidden
                    style={{
                      left: `${med.bbox.x * 100}%`,
                      top: `${med.bbox.y * 100}%`,
                      width: `${med.bbox.width * 100}%`,
                      height: `${med.bbox.height * 100}%`,
                    }}
                    className="pointer-events-none absolute rounded border-2 border-coral bg-coral/15"
                  />
                ) : null,
              )}
            </div>
            {selected.error && <p className="text-body text-ink-secondary">{selected.error}</p>}
            {(selected.status === "skipped" || selected.status === "failed") && (
              <Button
                variant="white"
                className="border border-line"
                onClick={() => {
                  setSelected(null);
                  onRetake();
                }}
              >
                {TEXT.scan.retakePage}
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}

export function SkippedPageLines({
  pages,
  onRetake,
}: {
  pages: readonly ScanPageSummary[];
  onRetake: () => void;
}) {
  const skipped = pages.filter((p) => p.status === "skipped" || p.status === "failed");
  if (skipped.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5 rounded-2xl border border-hairline bg-card px-3.5 py-2.5 text-label text-ink-secondary">
      {skipped.map((page) => (
        <div key={page.page_index} className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {page.error ??
              (page.doc_type
                ? TEXT.scan.pageSkipped(page.page_index + 1, page.doc_type)
                : TEXT.scan.pageUnknownSkipped(page.page_index + 1))}
          </span>
          <button
            type="button"
            onClick={onRetake}
            className="font-semibold text-coral underline underline-offset-2"
          >
            {TEXT.scan.retakePage}
          </button>
        </div>
      ))}
    </div>
  );
}
