"use client";

import { useState } from "react";
import { Button } from "@/components/design/Button";
import { Sheet } from "@/components/design/Sheet";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import type { ScanPageSummary } from "../scan-api";
import { PhotoDeleted, usePhotoCopy } from "./PanelPhoto";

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

/** One page's photo, or nothing in place of one that does not load. */
function PagePhoto({ scanId, page, className }: { scanId: string; page: ScanPageSummary; className: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      // It may have failed before the page came alive, when nothing was listening.
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setFailed(true);
      }}
      onError={() => setFailed(true)}
      src={`/api/scan/${encodeURIComponent(scanId)}/pages/${page.page_index}/image`}
      alt={TEXT.scan.pageLabel(page.page_index + 1)}
      className={className}
    />
  );
}

/** Each page that still has its photo. Where photos were deleted, one line says why there are none. */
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
  const copy = usePhotoCopy(scanId);
  if (pages.length === 0) return null;

  const withPhoto = pages.filter((page) => !page.photo_deleted);
  // This device's own copy is already on screen, or already says it was deleted.
  const sayDeleted = withPhoto.length < pages.length && copy === null;
  const pageBoxes = selected
    ? medicines.filter((m) => m.bbox && (m.pageIndex ?? 0) === selected.page_index)
    : [];

  return (
    <>
      {sayDeleted && <PhotoDeleted />}
      {withPhoto.length > 0 && (
        <div aria-label="Scan pages" className="flex flex-wrap gap-2">
          {withPhoto.map((page) => (
            <button
              key={page.page_index}
              type="button"
              onClick={() => setSelected(page)}
              className="relative flex flex-col items-center gap-1 rounded-xl border border-hairline bg-card p-1.5 text-label hover:border-line"
            >
              <div className="relative size-14 overflow-hidden rounded-lg bg-page">
                <PagePhoto scanId={scanId} page={page} className="size-full object-cover" />
                <span
                  aria-label={stateLabel(page.status)}
                  className={`absolute top-1 right-1 size-2.5 rounded-full ring-2 ring-card ${stateDotClass(page.status)}`}
                />
              </div>
              <span className="text-ink-secondary">{TEXT.scan.pageLabel(page.page_index + 1)}</span>
            </button>
          ))}
        </div>
      )}

      <Sheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Page ${selected.page_index + 1}` : ""}
      >
        {selected && (
          <div className="flex flex-col gap-3">
            <div className="relative overflow-hidden rounded-2xl border border-hairline bg-page">
              <PagePhoto key={selected.page_index} scanId={scanId} page={selected} className="w-full object-contain" />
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
