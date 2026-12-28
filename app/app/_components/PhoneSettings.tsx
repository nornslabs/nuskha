"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/design/Button";
import { useApp } from "./app-context";
import { setPhoneStatus, usePhoneStatus, type PhoneStatus } from "../_store/phones";

const COPY = {
  heading: "Call phone numbers",
  patientLabel: "Patient phone",
  familyLabel: "Family phone",
  notSet: "Not set",
  edit: "Edit",
  add: "Add numbers",
  cancel: "Cancel",
  save: "Save",
  saving: "Saving...",
  patientPlaceholder: "+91 98765 43210",
  familyPlaceholder: "+91 98765 43211",
  invalidPatient: "Enter a valid 10-digit patient mobile number.",
  invalidFamily: "Enter a valid 10-digit family mobile number.",
  saveFailed: "Could not save phone numbers. Please try again.",
  saved: "Phone numbers saved.",
  note: "Used for daily reminder calls and family alerts on any keypad phone. Stored encrypted.",
} as const;

export function PhoneSettings() {
  const { isSignedIn } = useApp();
  const status = usePhoneStatus();
  const [editing, setEditing] = useState(false);
  const [patientPhone, setPatientPhone] = useState("");
  const [familyPhone, setFamilyPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  if (!isSignedIn) return null;

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const payload: { patientPhone?: string; familyPhone?: string } = {};
    if (patientPhone.trim()) payload.patientPhone = patientPhone.trim();
    if (familyPhone.trim()) payload.familyPhone = familyPhone.trim();

    try {
      const res = await fetch("/api/auth/phones", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as PhoneStatus & { error?: string; field?: string };
      if (!res.ok) {
        setMessage({
          kind: "error",
          text:
            json.field === "patientPhone"
              ? COPY.invalidPatient
              : json.field === "familyPhone"
                ? COPY.invalidFamily
                : COPY.saveFailed,
        });
        return;
      }
      setPhoneStatus(json);
      setPatientPhone("");
      setFamilyPhone("");
      setEditing(false);
      setMessage({ kind: "ok", text: COPY.saved });
    } catch {
      setMessage({ kind: "error", text: COPY.saveFailed });
    } finally {
      setSaving(false);
    }
  }

  const hasAny = status.hasPatientPhone || status.hasFamilyPhone;

  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-hairline bg-card p-4 tablet:rounded-none tablet:border-0 tablet:border-t tablet:bg-transparent tablet:px-0 tablet:pt-4 tablet:pb-0">
      <div className="flex items-center justify-between gap-2">
        <p className="text-label font-semibold text-ink">{COPY.heading}</p>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              setEditing(true);
            }}
            className="cursor-pointer rounded-full border border-hairline bg-page px-3 py-1 text-label font-semibold text-ink hover:bg-tint"
          >
            {hasAny ? COPY.edit : COPY.add}
          </button>
        )}
      </div>

      {!editing ? (
        <div className="flex flex-col gap-1.5 text-body">
          <div className="flex items-center justify-between gap-2">
            <span className="text-label text-ink-secondary">{COPY.patientLabel}</span>
            <span className="font-medium text-ink">{status.patientPhoneMasked ?? COPY.notSet}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-label text-ink-secondary">{COPY.familyLabel}</span>
            <span className="font-medium text-ink">{status.familyPhoneMasked ?? COPY.notSet}</span>
          </div>
          <p className="mt-1 text-label text-ink-secondary">{COPY.note}</p>
        </div>
      ) : (
        <form onSubmit={handleSave} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-label text-ink-secondary">{COPY.patientLabel}</span>
            <input
              type="tel"
              inputMode="tel"
              placeholder={status.patientPhoneMasked ?? COPY.patientPlaceholder}
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              className="min-h-11 rounded-2xl border border-hairline bg-page px-3.5 text-body text-ink outline-none focus:border-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-label text-ink-secondary">{COPY.familyLabel}</span>
            <input
              type="tel"
              inputMode="tel"
              placeholder={status.familyPhoneMasked ?? COPY.familyPlaceholder}
              value={familyPhone}
              onChange={(e) => setFamilyPhone(e.target.value)}
              className="min-h-11 rounded-2xl border border-hairline bg-page px-3.5 text-body text-ink outline-none focus:border-ink"
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? COPY.saving : COPY.save}
            </Button>
            <Button
              type="button"
              variant="white"
              className="flex-1"
              disabled={saving}
              onClick={() => {
                setEditing(false);
                setMessage(null);
              }}
            >
              {COPY.cancel}
            </Button>
          </div>
        </form>
      )}

      {message && (
        <p className={message.kind === "error" ? "text-label text-coral-text" : "text-label text-ink-secondary"} role="status">
          {message.text}
        </p>
      )}
    </section>
  );
}
