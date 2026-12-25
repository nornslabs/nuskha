"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import type { StripCheckResult } from "@/lib/strip-check/workflow";
import { TEXT } from "@/lib/text";
import type { Scan } from "../scan-api";

type StripCheckButtonProps = {
  scan: Scan | null;
  /** When provided, hands the selected file and its preview URL to the conversation flow. */
  onCheck?: (file: File, imageUrl: string) => void;
};

export function StripCheckButton({ scan, onCheck }: StripCheckButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<StripCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!scan) return null;

  async function onFileSelected(file: File | undefined) {
    if (!file || !scan) return;
    if (inputRef.current) inputRef.current.value = "";
    if (onCheck) {
      const imageUrl = URL.createObjectURL(file);
      onCheck(file, imageUrl);
      return;
    }
    setChecking(true);
    setError(null);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("photo", file);
      const res = await fetch(`/api/scan/${scan.id}/strip-check`, {
        method: "POST",
        headers: { "x-prescription-secret": scan.secret },
        body: formData,
      });
      if (!res.ok) {
        setError(TEXT.medicines.stripCheck.failed);
        return;
      }
      const data = (await res.json()) as StripCheckResult;
      setResult(data);
      if (data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        void audio.play().catch(() => {});
      }
    } catch {
      setError(TEXT.medicines.stripCheck.failed);
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(event) => void onFileSelected(event.target.files?.[0])}
      />
      <Button
        variant="white"
        className="w-full"
        disabled={checking}
        onClick={() => inputRef.current?.click()}
      >
        {checking ? TEXT.medicines.stripCheck.checking : TEXT.medicines.stripCheck.button}
      </Button>
      {error && <p role="status" className="text-label text-warning">{error}</p>}
      {result && (
        <div
          role="status"
          className={`rounded-2xl border p-3 text-body ${
            result.status === "matched"
              ? "border-line bg-card text-ink"
              : "border-warning bg-card text-warning"
          }`}
        >
          <p className="font-medium">
            {result.status === "matched"
              ? TEXT.medicines.stripCheck.matched(result.matchedMedicine ?? "")
              : result.status === "not_on_prescription"
                ? TEXT.medicines.stripCheck.notOnPrescription(result.detectedName ?? "")
                : TEXT.medicines.stripCheck.unclear}
          </p>
          <p className="mt-1">{result.message}</p>
        </div>
      )}
    </div>
  );
}
