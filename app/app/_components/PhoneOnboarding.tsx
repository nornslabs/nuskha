"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { setPhoneStatus, type PhoneStatus } from "../_store/phones";

type PhoneOnboardingProps = {
  onDone: () => void;
};

const COPY = {
  title: "Add call numbers",
  subtitle: "Used only for daily voice reminder calls and family alerts. Works on any basic keypad phone. Stored encrypted.",
  patientLabel: "Patient phone number",
  patientPlaceholder: "+91 98765 43210",
  familyLabel: "Family phone number",
  familyPlaceholder: "+91 98765 43211",
  save: "Save numbers",
  saving: "Saving...",
  skip: "Skip for now",
  invalidPatient: "Enter a valid 10-digit patient mobile number.",
  invalidFamily: "Enter a valid 10-digit family mobile number.",
  saveFailed: "Could not save phone numbers. Please try again.",
} as const;

export function PhoneOnboarding({ onDone }: PhoneOnboardingProps) {
  const [patientPhone, setPatientPhone] = useState("");
  const [familyPhone, setFamilyPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(payload: { patientPhone?: string; familyPhone?: string; skip?: boolean }) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/phones", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as PhoneStatus & { error?: string; field?: string };
      if (!res.ok) {
        setError(
          json.field === "patientPhone"
            ? COPY.invalidPatient
            : json.field === "familyPhone"
              ? COPY.invalidFamily
              : COPY.saveFailed,
        );
        return;
      }
      setPhoneStatus(json);
      onDone();
    } catch {
      setError(COPY.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  function handleSave(event: FormEvent) {
    event.preventDefault();
    void submit({
      patientPhone: patientPhone.trim(),
      familyPhone: familyPhone.trim(),
    });
  }

  return (
    <div className="relative isolate mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-8">
      <Haze />
      <form
        onSubmit={handleSave}
        className="flex flex-col gap-4 rounded-3xl border border-hairline bg-card p-6 shadow-sm"
      >
        <div>
          <h1 className="text-screen text-balance">{COPY.title}</h1>
          <p className="mt-1 text-body text-ink-secondary">{COPY.subtitle}</p>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-label font-medium text-ink">{COPY.patientLabel}</span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={COPY.patientPlaceholder}
            value={patientPhone}
            onChange={(e) => setPatientPhone(e.target.value)}
            className="min-h-12 rounded-2xl border border-hairline bg-page px-4 text-body text-ink outline-none focus:border-ink"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-label font-medium text-ink">{COPY.familyLabel}</span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={COPY.familyPlaceholder}
            value={familyPhone}
            onChange={(e) => setFamilyPhone(e.target.value)}
            className="min-h-12 rounded-2xl border border-hairline bg-page px-4 text-body text-ink outline-none focus:border-ink"
          />
        </label>

        {error && <p className="text-label text-coral-text" role="alert">{error}</p>}

        <Button type="submit" disabled={saving}>
          {saving ? COPY.saving : COPY.save}
        </Button>
        <Button
          type="button"
          variant="text"
          disabled={saving}
          onClick={() => void submit({ skip: true })}
        >
          {COPY.skip}
        </Button>
      </form>
    </div>
  );
}
