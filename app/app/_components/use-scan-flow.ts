"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "@/lib/records";
import {
  clearPendingServerDelete,
  clearSavedPrescriptions,
  getSavedPrescription,
  listPendingServerDeletes,
  listSavedPrescriptions,
  queuePendingServerDelete,
  removeSavedPrescription,
  savePrescriptionOnDevice,
  setSavedPerson,
  type DeviceSavedPrescription,
} from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import { forgetConversations } from "../_store/conversation";
import { saveLanguage, savedLanguage, useSavedLanguage } from "../_store/language";
import { PACES, savedSpeed } from "../_store/speed";
import * as api from "./scan-api";
import { forgetFamilyAudio } from "./share/use-family-share";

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

/** Keeps an explained prescription on the phone. Reading it again keeps its name and date. */
function keepOnDevice({ id, secret }: api.Scan, result: api.Explanation): DeviceSavedPrescription[] {
  const known = getSavedPrescription(id);
  return savePrescriptionOnDevice({
    id,
    secret,
    createdAt: known?.createdAt ?? new Date().toISOString(),
    person: known?.person ?? null,
    language: result.language,
    summary: result.summary,
    safetyLine: result.safetyLine,
    medicines: result.medicines,
    notSurePrescription: result.notSurePrescription,
    partial: result.partial,
    clips: {},
    messages: [],
  });
}

/** A saved copy, as the explanation it was saved from. */
function fromDevice(item: DeviceSavedPrescription): api.Explanation {
  return {
    language: item.language,
    summary: item.summary ?? "",
    safetyLine: item.safetyLine,
    medicines: item.medicines,
    notSurePrescription: item.notSurePrescription ?? false,
    partial: item.partial ?? false,
  };
}

/** Deletes the server's copy, or queues that for when the phone is back online (R7.22). */
async function deleteFromServer({ id, secret }: api.Scan): Promise<void> {
  try {
    const response = await fetch(`/api/scan/${id}`, {
      method: "DELETE",
      headers: { "x-prescription-secret": secret },
    });
    if (!response.ok && response.status !== 404) queuePendingServerDelete(id, secret);
  } catch {
    queuePendingServerDelete(id, secret);
  }
}

export type ScanFlowEvents = {
  /** A prescription is on its way: a file was accepted, or a saved one was found. */
  onStart: () => void;
};

export type ScanFlow = ReturnType<typeof useScanFlow>;

/** One prescription, from the chosen file to its explanation. */
export function useScanFlow({ onStart }: ScanFlowEvents) {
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
  // The file did not get there.
  const [uploadFailed, setUploadFailed] = useState(false);
  // The chosen file. It is not sent until the patient says so.
  const [photo, setPhoto] = useState<Photo | null>(null);
  const chosenLanguage = useSavedLanguage();
  const language: Language = chosenLanguage ?? "en-IN";
  // What is saved on this phone, newest first.
  const [savedItems, setSavedItems] = useState<DeviceSavedPrescription[]>([]);
  // A saved one is shown from the phone, without asking the server.
  const [offlineOpened, setOfflineOpened] = useState(false);
  // The saved copy's language, when it is another one and cannot be explained again now.
  const [savedIn, setSavedIn] = useState<Language | null>(null);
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
    startTransition(() => {
      if (restored) setScan(restored);
      setSavedItems(listSavedPrescriptions());
    });
    if (restored) onStart();
    void flushDeletes();
    const onOnline = () => void flushDeletes();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [onStart, flushDeletes]);

  /** The server did not deliver, so the phone's copy will have to do. */
  const fallBack = useCallback((kept: DeviceSavedPrescription | null, cause: unknown, message: string) => {
    // Never shown in a language other than the one chosen (R3.17).
    if (kept && kept.language === savedLanguage()) setExplanation(fromDevice(kept));
    else if (kept && api.isOutOfReach(cause)) setSavedIn(kept.language);
    else setError(message);
  }, []);

  const explain = useCallback(async (current: api.Scan) => {
    const asked = generation.current;
    const wanted = () => generation.current === asked;
    setError(null);
    setSavedIn(null);
    const language = savedLanguage();
    const kept = getSavedPrescription(current.id);
    if (kept && kept.language !== language) {
      // Nothing made in the other language may be played or asked about again (R3.17).
      forgetFamilyAudio(current.id);
      forgetConversations(current.id);
    }
    try {
      const result = await api.fetchExplanation(current, language, wanted);
      if (!result || !wanted()) return;
      setSavedItems(keepOnDevice(current, result));
      setRecording(true);
      await api.recordSummary(current, PACES[savedSpeed()], wanted);
      if (!wanted()) return;
      setExplanation(result);
      setRecording(false);
    } catch (cause) {
      if (wanted()) fallBack(kept, cause, TEXT.app.retryExplanation);
    }
  }, [fallBack]);

  // A new language has the open prescription explained again, from what was read (R3.17).
  const lastLanguage = useRef(chosenLanguage);
  useEffect(() => {
    const before = lastLanguage.current;
    lastLanguage.current = chosenLanguage;
    // Undefined while the phone is still being asked, which is not a change.
    if (before === undefined || !chosenLanguage || chosenLanguage === before) return;
    // Still being read: it will be explained in the new language when it gets there.
    if (!scan || status !== "ready" || explanation?.language === chosenLanguage) return;
    generation.current += 1;
    startTransition(() => {
      setExplanation(null);
      setRecording(false);
      void explain(scan);
    });
  }, [chosenLanguage, scan, status, explanation, explain]);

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
        } catch (cause) {
          if (!active) return;
          const kept = getSavedPrescription(current.id);
          if (kept) {
            // Opened from the phone from here on, as from the saved list.
            setOfflineOpened(true);
            setStatus("ready");
            setSummary(kept.summary);
          }
          fallBack(kept, cause, TEXT.app.scanUnavailable);
          return;
        }
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [scan, offlineOpened, restartPolling, explain, fallBack]);

  function clear() {
    setOfflineOpened(false);
    setStatus("idle");
    setSummary(null);
    setExplanation(null);
    setRecording(false);
    setTimedOut(false);
    setError(null);
    setSavedIn(null);
    setUploadFailed(false);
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
      setUploadFailed(true);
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

  function openSaved(item: DeviceSavedPrescription) {
    generation.current += 1;
    setOfflineOpened(true);
    const opened = { id: item.id, secret: item.secret };
    setScan(opened);
    setUploading(false);
    setPhoto(null);
    setStatus("ready");
    setSummary(item.summary);
    setRecording(false);
    setTimedOut(false);
    setError(null);
    setSavedIn(null);
    const otherLanguage = item.language !== savedLanguage();
    setExplanation(otherLanguage ? null : fromDevice(item));
    if (otherLanguage) void explain(opened);
  }

  /** Who a saved prescription is for (R7.3). */
  function renameSaved(id: string, person: string) {
    setSavedPerson(id, person);
    setSavedItems(listSavedPrescriptions());
  }

  async function deleteSaved(item: DeviceSavedPrescription) {
    removeSavedPrescription(item.id);
    setSavedItems(listSavedPrescriptions());
    // It may be on screen, or be the one a reload would bring back.
    if (scan?.id === item.id) startOver();
    else if (api.savedScan()?.id === item.id) api.forgetScan();
    await deleteFromServer(item);
  }

  async function deleteAllSaved() {
    // The one being read is not on the list yet, but the server has it.
    const open = [scan, api.savedScan()].filter((found) => found !== null);
    const all = new Map([...open, ...listSavedPrescriptions()].map((item) => [item.id, item]));
    clearSavedPrescriptions();
    setSavedItems([]);
    startOver();
    for (const item of all.values()) await deleteFromServer(item);
  }

  return {
    scan, status, summary, explanation, recording, timedOut, error, savedIn, language, uploading, uploadFailed, photo, savedItems,
    setLanguage: saveLanguage, choose, upload, retry, readAnyway, startOver,
    openSaved, renameSaved, deleteSaved, deleteAllSaved,
    /** Picks up again after the server could not be reached or the explanation failed. */
    resume: () => {
      setError(null);
      // A saved one is not polled, so only its explanation is asked for again.
      if (offlineOpened && scan) void explain(scan);
      else setRestartPolling((value) => value + 1);
    },
  };
}
