"use client";

import { startTransition, useCallback, useEffect, useState } from "react";
import ExplanationPlayer from "@/components/ExplanationPlayer";
import type { Language, Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";

const DEVICE_SCAN_KEY = "nuskha.active-scan.v1";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

type Scan = { id: string; secret: string };
type Explanation = {
  summary: string;
  safetyLine: string;
  medicines: Medicine[];
  notSurePrescription: boolean;
  partial: boolean;
};
type ScanResponse = {
  status: "uploaded" | "checking" | "rejected" | "reading" | "ready" | "failed";
  summary: string | null;
  timedOut: boolean;
  notSurePrescription: boolean;
  partial: boolean;
};

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

export default function AppPage() {
  const [scan, setScan] = useState<Scan | null>(null);
  const [status, setStatus] = useState<ScanResponse["status"] | "idle">("idle");
  const [summary, setSummary] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRead, setConfirmRead] = useState(false);
  const [restartPolling, setRestartPolling] = useState(0);
  const [language, setLanguage] = useState<Language>("en-IN");

  useEffect(() => {
    try {
      const value = window.localStorage.getItem(DEVICE_SCAN_KEY);
      if (!value) return;
      const saved = JSON.parse(value) as Partial<Scan>;
      if (typeof saved.id === "string" && typeof saved.secret === "string") {
        const restored = { id: saved.id, secret: saved.secret };
        startTransition(() => setScan(restored));
      }
      else window.localStorage.removeItem(DEVICE_SCAN_KEY);
    } catch {
      window.localStorage.removeItem(DEVICE_SCAN_KEY);
    }
  }, []);

  const explain = useCallback(async (current: Scan): Promise<boolean> => {
    try {
      for (let attempt = 0; attempt < 90; attempt += 1) {
        const response = await fetch(`/api/scan/${current.id}/explain`, {
          method: "POST",
          headers: { "x-prescription-secret": current.secret },
        });
        if (response.status === 202) {
          await wait(1_000);
          continue;
        }
        if (!response.ok) throw new Error("explanation_unavailable");
        const result = await response.json() as Explanation;
        setExplanation(result);
        return true;
      }
    } catch {
      setError(TEXT.app.retryExplanation);
    }
    setError(TEXT.app.retryExplanation);
    return false;
  }, []);

  useEffect(() => {
    if (!scan) return;
    const current = scan;
    let active = true;

    async function run() {
      while (active) {
        try {
          const response = await fetch(`/api/scan/${current.id}`, {
            headers: { "x-prescription-secret": current.secret },
            cache: "no-store",
          });
          if (response.status === 404) throw new Error("scan_not_found");
          if (!response.ok) throw new Error("scan_unavailable");
          const result = await response.json() as ScanResponse;
          if (!active) return;
          setStatus(result.status);
          setSummary(result.summary);
          setTimedOut(result.timedOut);

          if (result.status === "ready") {
            if (active) await explain(current);
            return;
          }
          if (result.status === "rejected" || result.status === "failed") return;
          if (result.timedOut) return;
          await wait(2_000);
        } catch {
          if (!active) return;
          setError(TEXT.app.scanUnavailable);
          return;
        }
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [scan, restartPolling, explain]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setExplanation(null);
    if (file.size > MAX_FILE_SIZE) {
      setError(TEXT.app.tooLarge);
      return;
    }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) && file.type !== "application/pdf") {
      setError(TEXT.app.unsupportedFile);
      return;
    }

    const form = new FormData();
    form.set("file", file);
    form.set("language", language);
    try {
      const response = await fetch("/api/scan", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "upload_failed");
      const next = { id: result.id as string, secret: result.secret as string };
      window.localStorage.setItem(DEVICE_SCAN_KEY, JSON.stringify(next));
      setScan(next);
      setStatus("uploaded");
      setSummary(null);
      setTimedOut(false);
    } catch {
      setError(TEXT.app.uploadFailed);
    }
  }

  async function retry() {
    if (!scan) return;
    setError(null);
    try {
      const response = await fetch(`/api/scan/${scan.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-prescription-secret": scan.secret },
        body: JSON.stringify({ retry: true }),
      });
      if (!response.ok) throw new Error("retry_failed");
      setTimedOut(false);
      setRestartPolling((value) => value + 1);
    } catch {
      setError(TEXT.app.retryFailed);
    }
  }

  async function readAnyway() {
    if (!scan) return;
    try {
      const response = await fetch(`/api/scan/${scan.id}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-prescription-secret": scan.secret },
        body: JSON.stringify({ confirmed: true }),
      });
      if (!response.ok) throw new Error("confirmation_failed");
      setConfirmRead(false);
      setStatus("reading");
      setRestartPolling((value) => value + 1);
    } catch {
      setError(TEXT.app.confirmFailed);
    }
  }

  function startOver() {
    window.localStorage.removeItem(DEVICE_SCAN_KEY);
    setScan(null);
    setStatus("idle");
    setSummary(null);
    setExplanation(null);
    setTimedOut(false);
    setConfirmRead(false);
    setError(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">{TEXT.appName}</h1>
        <p className="mt-2">{TEXT.app.intro}</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-700 p-3">{error}</p>}

      {explanation && scan ? (
        <ExplanationPlayer
          id={scan.id}
          secret={scan.secret}
          summary={explanation.summary}
          safetyLine={explanation.safetyLine}
          medicines={explanation.medicines}
          notSurePrescription={explanation.notSurePrescription}
          partial={explanation.partial}
        />
      ) : scan ? (
        <section className="flex flex-col gap-4 rounded-2xl border p-4" aria-live="polite">
          <h2 className="font-semibold">{TEXT.app.status[status === "idle" ? "uploaded" : status]}</h2>
          {summary && <p>{summary}</p>}
          {status === "ready" && error && <button type="button" onClick={() => { setError(null); void explain(scan); }} className="rounded-full bg-rose-700 px-5 py-3 font-semibold text-white">{TEXT.app.retryExplanationButton}</button>}
          {timedOut && <button type="button" onClick={() => void retry()} className="rounded-full bg-rose-700 px-5 py-3 font-semibold text-white">{TEXT.app.retry}</button>}
          {status === "rejected" && (
            <>
              <button type="button" onClick={() => setConfirmRead(true)} className="rounded-full border px-5 py-3 font-semibold">{TEXT.app.readAnyway}</button>
              {confirmRead && (
                <div role="alertdialog" aria-label={TEXT.app.confirmReadingLabel}>
                  <p>{TEXT.app.confirmReading}</p>
                  <button type="button" onClick={() => void readAnyway()} className="mr-2 rounded-full bg-rose-700 px-4 py-2 text-white">{TEXT.app.confirmAndRead}</button>
                  <button type="button" onClick={() => setConfirmRead(false)} className="rounded-full border px-4 py-2">{TEXT.app.cancel}</button>
                </div>
              )}
            </>
          )}
          {(status === "failed" || status === "rejected") && <button type="button" onClick={startOver} className="rounded-full border px-5 py-3 font-semibold">{TEXT.app.anotherPhoto}</button>}
        </section>
      ) : (
        <section className="flex flex-col gap-3 rounded-2xl border p-4">
          <label htmlFor="explanation-language" className="font-semibold">{TEXT.app.language}</label>
          <select id="explanation-language" aria-label={TEXT.app.chooseLanguage} value={language} onChange={(event) => setLanguage(event.target.value as Language)} className="rounded-lg border bg-white px-3 py-2 text-base">
            {Object.entries(TEXT.app.languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
          <label htmlFor="prescription-file" className="font-semibold">{TEXT.app.chooseFile}</label>
          <input
            id="prescription-file"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
            onChange={(event) => void upload(event.currentTarget.files?.[0])}
          />
          <p className="text-sm">{TEXT.app.maxFileSize}</p>
        </section>
      )}

      <footer className="mt-auto text-sm">{TEXT.safetyLine}</footer>
    </div>
  );
}
