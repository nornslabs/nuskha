"use client";

import { useState } from "react";
import { Button } from "@/components/design/Button";
import {
  countDetailsToConfirm,
  type DeviceSavedPrescription,
} from "@/lib/saved/device-store";

export function SavedPrescriptionsPanel({
  items,
  onOpen,
  onDeleteOne,
  onDeleteAll,
}: {
  items: DeviceSavedPrescription[];
  onOpen: (item: DeviceSavedPrescription) => void;
  onDeleteOne: (item: DeviceSavedPrescription) => void;
  onDeleteAll: () => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  if (items.length === 0) {
    return (
      <section aria-label="Saved prescriptions" className="mt-4 rounded-2xl border border-hairline bg-card p-4 text-label text-ink-secondary">
        <p>No saved prescriptions yet.</p>
        <p className="mt-1">
          Prescriptions stay on this device only. Clearing phone or browser storage empties this list.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Saved prescriptions" className="mt-4 flex flex-col gap-3 rounded-2xl border border-hairline bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-medicine">Saved prescriptions</h2>
        {!confirmAll ? (
          <Button variant="text" onClick={() => setConfirmAll(true)}>
            Delete everything
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button
              onClick={() => {
                setConfirmAll(false);
                onDeleteAll();
              }}
            >
              Confirm delete all
            </Button>
            <Button variant="white" onClick={() => setConfirmAll(false)}>
              Cancel
            </Button>
          </div>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {items.map((item) => {
          const confirmCount = countDetailsToConfirm(item.medicines);
          const date = new Date(item.createdAt).toLocaleDateString();
          return (
            <li key={item.id} className="flex flex-col gap-2 rounded-xl border border-hairline bg-page p-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpen(item)}
                  className="text-left font-medium"
                >
                  <span>{item.person ?? "Prescription"}</span>
                  <span className="block text-label text-ink-secondary">
                    {item.medicines.length} {item.medicines.length === 1 ? "medicine" : "medicines"}
                    {confirmCount > 0 ? ` · ${confirmCount} to confirm` : ""} · {date}
                  </span>
                </button>
                {confirmId !== item.id ? (
                  <Button variant="text" onClick={() => setConfirmId(item.id)}>
                    Delete
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      onClick={() => {
                        setConfirmId(null);
                        onDeleteOne(item);
                      }}
                    >
                      Confirm delete
                    </Button>
                    <Button variant="white" onClick={() => setConfirmId(null)}>
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-label text-ink-secondary">
        Prescriptions are saved on this device only. Clearing phone or browser storage removes them.
      </p>
    </section>
  );
}
