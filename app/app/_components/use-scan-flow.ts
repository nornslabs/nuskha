"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { getSavedLanguage, saveLanguage } from "@/lib/language-store";
import type { Language } from "@/lib/records";
import {
  clearPendingServerDelete,
  clearSavedPrescriptions,
  listPendingServerDeletes,
  listSavedPrescriptions,
  queuePendingServerDelete,
  removeSavedPrescription,
  savePrescriptionOnDevice,
  type DeviceSavedPrescription,
} from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import * as api from "./scan-api";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

export type ScanStatus = api.ScanResponse["status"] | "idle";

function refusal(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) return TEXT.app.tooLarge;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) && file.type !== "application/pdf") return TEXT.app.unsupportedFile;
  return null;
}

/** One prescription, from the chosen file to its explanation. */
export function useScanFlow() {
  const [scan, setScan] = useState<api.Scan | null>(null);
  const [status, setStatus] = useState<ScanStatus>("idle");
  const [summary, setSummary] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<api.Explanation | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restartPolling, setRestartPolling] = useState(0);
  const [language, setLanguage] = useState<Language>("en-IN");
  const [savedItems, setSavedItems] = useState<DeviceSavedPrescription[]>([]);
  const [offlineOpened, setOfflineOpened] = useState(false);
  // Goes up on "new prescription", so late answers about the old one are dropped.
  const generation = useRef(0);

  const flushDeletes = useCallback(async () => {
    const pending = listPendingServerDeletes();
    for (const entry of pending) {
      try {
        const res = await fetch(`/api/scan/${entry.id}`, {
          method: "DELETE",
          headers: { "x-prescription-secret": entry.secret },
        });
        if (res.ok || res.status === 404) {
          clearPendingServerDelete(entry.id);
        }
      } catch {
        // Still offline; try again on next reconnect.
      }
    }
  }, []);

  useEffect(() => {
    const restored = api.savedScan();
    const storedLanguage = getSavedLanguage();
    startTransition(() => {
      if (restored) setScan(restored);
      setLanguage(storedLanguage);
      setSavedItems(listSavedPrescriptions());
    });
    void flushDeletes();
    const onOnline = () => void flushDeletes();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flushDeletes]);

  const explain = useCallback(async (current: api.Scan) => {
    const asked = generation.current;
    const wanted = () => generation.current === asked;
    setError(null);
    try {
      const result = await api.fetchExplanation(current, wanted);
      if (result && wanted()) {
        setExplanation(result);
        const nextSaved = savePrescriptionOnDevice({
          id: current.id,
          secret: current.secret,
          createdAt: new Date().toISOString(),
          person: null,
          language: result.language,
          summary: result.summary,
          safetyLine: result.safetyLine,
          medicines: result.medicines,
          clips: {},
          messages: [],
        });
        setSavedItems(nextSaved);
      }
    } catch {
      if (wanted()) setError(TEXT.app.retryExplanation);
    }
  }, []);

  useEffect(() => {
    if (!scan || offlineOpened) return;
    const current = scan;
    let active = true;

    async function run() {
      while (active) {
        try {
          const result = await api.fetchScan(current);
          if (!active) return;
          setStatus(result.status);
          setSummary(result.summary);
          setTimedOut(result.timedOut);

          if (result.status === "ready") return void (await explain(current));
          if (result.status === "rejected" || result.status === "failed" || result.timedOut) return;
          await api.wait(2_000);
        } catch {
          if (active) setError(TEXT.app.scanUnavailable);
          return;
        }
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [scan, restartPolling, explain]);

  function clear() {
    setOfflineOpened(false);
    setStatus("idle");
    setSummary(null);
    setExplanation(null);
    setTimedOut(false);
    setError(null);
  }

  async function upload(file: File) {
    const asked = generation.current;
    clear();
    const refused = refusal(file);
    if (refused) return setError(refused);
    try {
      const next = await api.uploadScan(file, language);
      if (generation.current !== asked) return;
      api.saveScan(next);
      setScan(next);
      setStatus("uploaded");
    } catch {
      if (generation.current === asked) setError(TEXT.app.uploadFailed);
    }
  }

  async function retry() {
    if (!scan) return;
    setError(null);
    try {
      await api.continueScan(scan, { retry: true });
      setTimedOut(false);
      setRestartPolling((value) => value + 1);
    } catch {
      setError(TEXT.app.retryFailed);
    }
  }

  async function readAnyway() {
    if (!scan) return;
    try {
      await api.continueScan(scan, { confirmed: true });
      setStatus("reading");
      setRestartPolling((value) => value + 1);
    } catch {
      setError(TEXT.app.confirmFailed);
    }
  }

  function startOver() {
    generation.current += 1;
    api.forgetScan();
    setScan(null);
    clear();
  }

  function openSaved(item: DeviceSavedPrescription) {
    generation.current += 1;
    setOfflineOpened(true);
    setScan({ id: item.id, secret: item.secret });
    setStatus("ready");
    setSummary(item.summary);
    setTimedOut(false);
    setError(null);
    setExplanation({
      language: item.language,
      summary: item.summary ?? "",
      safetyLine: item.safetyLine,
      medicines: item.medicines,
      notSurePrescription: false,
      partial: false,
    });
  }

  async function deleteSaved(item: DeviceSavedPrescription) {
    removeSavedPrescription(item.id);
    setSavedItems(listSavedPrescriptions());
    if (scan?.id === item.id) startOver();
    try {
      const res = await fetch(`/api/scan/${item.id}`, {
        method: "DELETE",
        headers: { "x-prescription-secret": item.secret },
      });
      if (!res.ok && res.status !== 404) {
        queuePendingServerDelete(item.id, item.secret);
      }
    } catch {
      queuePendingServerDelete(item.id, item.secret);
    }
  }

  async function deleteAllSaved() {
    const items = listSavedPrescriptions();
    clearSavedPrescriptions();
    setSavedItems([]);
    startOver();
    for (const item of items) {
      try {
        const res = await fetch(`/api/scan/${item.id}`, {
          method: "DELETE",
          headers: { "x-prescription-secret": item.secret },
        });
        if (!res.ok && res.status !== 404) {
          queuePendingServerDelete(item.id, item.secret);
        }
      } catch {
        queuePendingServerDelete(item.id, item.secret);
      }
    }
  }

  function updateLanguage(next: Language) {
    saveLanguage(next);
    setLanguage(next);
  }

  return {
    scan, status, summary, explanation, timedOut, error, language, savedItems,
    setLanguage: updateLanguage, upload, retry, readAnyway, startOver, openSaved, deleteSaved, deleteAllSaved,
    retryExplanation: () => { if (scan) void explain(scan); },
  };
}
