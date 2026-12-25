"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { saveLanguage, useSavedLanguage } from "../_store/language";
import { PACES, savedSpeed } from "../_store/speed";
import * as api from "./scan-api";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Where a photo came from, so "Take again" opens the same thing. */
export type PhotoSource = "camera" | "files";

export type Photo = { file: File; source: PhotoSource };

export type ScanStatus = api.ScanResponse["status"] | "idle";

function refusal(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) return TEXT.app.tooLarge;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) && file.type !== "application/pdf") return TEXT.app.unsupportedFile;
  return null;
}

export type ScanFlowEvents = {
  /** A prescription is on its way: a file was accepted, or a saved one was found. */
  onStart: () => void;
  /** The file did not get there. */
  onUploadFailed: () => void;
};

export type ScanFlow = ReturnType<typeof useScanFlow>;

/** One prescription, from the chosen file to its explanation. */
export function useScanFlow({ onStart, onUploadFailed }: ScanFlowEvents) {
  const [scan, setScan] = useState<api.Scan | null>(null);
  const [status, setStatus] = useState<ScanStatus>("idle");
  const [summary, setSummary] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<api.Explanation | null>(null);
  // Written, and the audio is being recorded. The explanation is kept back until then.
  const [recording, setRecording] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restartPolling, setRestartPolling] = useState(0);
  const [uploading, setUploading] = useState(false);
  // The chosen file. It is not sent until the patient says so.
  const [photo, setPhoto] = useState<Photo | null>(null);
  const language: Language = useSavedLanguage() ?? "en-IN";
  // Goes up on "new prescription", so late answers about the old one are dropped.
  const generation = useRef(0);

  useEffect(() => {
    const restored = api.savedScan();
    if (!restored) return;
    startTransition(() => setScan(restored));
    onStart();
  }, [onStart]);

  const explain = useCallback(async (current: api.Scan) => {
    const asked = generation.current;
    const wanted = () => generation.current === asked;
    setError(null);
    try {
      const result = await api.fetchExplanation(current, wanted);
      if (!result || !wanted()) return;
      setRecording(true);
      await api.recordSummary(current, PACES[savedSpeed()], wanted);
      if (!wanted()) return;
      setExplanation(result);
      setRecording(false);
    } catch {
      if (wanted()) setError(TEXT.app.retryExplanation);
    }
  }, []);

  useEffect(() => {
    if (!scan) return;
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
    setStatus("idle");
    setSummary(null);
    setExplanation(null);
    setRecording(false);
    setTimedOut(false);
    setError(null);
  }

  /** Keeps a chosen file to be checked. False when it cannot be read. */
  function choose(file: File, source: PhotoSource): boolean {
    const refused = refusal(file);
    setError(refused);
    if (refused) return false;
    setPhoto({ file, source });
    return true;
  }

  async function upload(file: File) {
    // A new file replaces whatever was on screen.
    generation.current += 1;
    const asked = generation.current;
    setScan(null);
    clear();
    setUploading(true);
    onStart();
    try {
      const next = await api.uploadScan(file, language);
      if (generation.current !== asked) return;
      api.saveScan(next);
      setScan(next);
      setStatus("uploaded");
    } catch {
      if (generation.current !== asked) return;
      setError(TEXT.app.uploadFailed);
      onUploadFailed();
    }
    setUploading(false);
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
    setError(null);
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
    setUploading(false);
    setPhoto(null);
    clear();
  }

  return {
    scan, status, summary, explanation, recording, timedOut, error, language, uploading, photo,
    setLanguage: saveLanguage, choose, upload, retry, readAnyway, startOver,
    retryExplanation: () => { if (scan) void explain(scan); },
  };
}
