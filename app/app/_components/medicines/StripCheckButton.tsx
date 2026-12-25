"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import type { StripCheckResult } from "@/lib/strip-check/workflow";
import type { Scan } from "../scan-api";

export function StripCheckButton({ scan }: { scan: Scan | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<StripCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!scan) return null;

  async function onFileSelected(file: File | undefined) {
    if (!file || !scan) return;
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
        setError("Could not check this strip just now.");
        return;
      }
      const data = (await res.json()) as StripCheckResult;
      setResult(data);
      if (data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        void audio.play().catch(() => {});
      }
    } catch {
      setError("Could not check this strip just now.");
    } finally {
      setChecking(false);
      if (inputRef.current) inputRef.current.value = "";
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
        {checking ? "Checking strip…" : "Check medicine strip"}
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
              ? `Matched: ${result.matchedMedicine}`
              : result.status === "not_on_prescription"
                ? `Not on prescription: ${result.detectedName}`
                : "Could not read strip clearly"}
          </p>
          <p className="mt-1">{result.message}</p>
        </div>
      )}
    </div>
  );
}
