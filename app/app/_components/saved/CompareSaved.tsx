"use client";

import { useState } from "react";
import type { SavedPrescription } from "@/lib/records";
import { diffPrescriptions } from "@/lib/saved/diff";
import { savedName } from "./SavedRow";

export function CompareSaved({ list }: { list: readonly SavedPrescription[] }) {
  const [open, setOpen] = useState(false);
  const [currentId, setCurrentId] = useState(() => list[0]?.id ?? "");
  const [previousId, setPreviousId] = useState(() => list[1]?.id ?? "");

  if (list.length < 2) return null;

  const current = list.find((item) => item.id === currentId) ?? list[0];
  const previous = list.find((item) => item.id === previousId) ?? list[1];
  const diff = current && previous && current.id !== previous.id ? diffPrescriptions(current, previous) : null;

  return (
    <section aria-label="Compare prescriptions" className="rounded-3xl border border-hairline bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-body font-semibold">Compare two prescriptions</h2>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-label rounded-full border border-line px-3 py-1 hover:bg-tint"
        >
          {open ? "Hide" : "Compare"}
        </button>
      </div>
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="text-label flex flex-col gap-1">
              <span>Newer</span>
              <select
                value={current?.id ?? ""}
                onChange={(e) => setCurrentId(e.target.value)}
                className="rounded-xl border border-line bg-card px-2.5 py-2 text-body"
              >
                {list.map((item) => (
                  <option key={item.id} value={item.id}>
                    {savedName(item.person)} ({new Date(item.createdAt).toLocaleDateString()})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-label flex flex-col gap-1">
              <span>Older</span>
              <select
                value={previous?.id ?? ""}
                onChange={(e) => setPreviousId(e.target.value)}
                className="rounded-xl border border-line bg-card px-2.5 py-2 text-body"
              >
                {list.map((item) => (
                  <option key={item.id} value={item.id}>
                    {savedName(item.person)} ({new Date(item.createdAt).toLocaleDateString()})
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!diff ? (
            <p className="text-label text-ink-secondary">Pick two different prescriptions to compare.</p>
          ) : (
            <div className="flex flex-col gap-2 text-body">
              {diff.added.length > 0 && <p><strong>Added:</strong> {diff.added.join(", ")}</p>}
              {diff.stopped.length > 0 && <p><strong>Stopped:</strong> {diff.stopped.join(", ")}</p>}
              {diff.changed.length > 0 && (
                <p>
                  <strong>Changed:</strong>{" "}
                  {diff.changed.map((c) => `${c.medicine} (${c.details})`).join("; ")}
                </p>
              )}
              {diff.duplicates.length > 0 && (
                <div role="status" className="rounded-2xl border border-warning bg-tint p-3 text-warning">
                  <p className="font-semibold">
                    Possible duplicates: {diff.duplicates.map((d) => d.medicine).join(", ")}
                  </p>
                  <p className="text-label mt-1">{diff.duplicates[0].warning}</p>
                </div>
              )}
              {diff.added.length === 0 && diff.stopped.length === 0 && diff.changed.length === 0 && (
                <p className="text-label text-ink-secondary">No medicine changes between these two prescriptions.</p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
