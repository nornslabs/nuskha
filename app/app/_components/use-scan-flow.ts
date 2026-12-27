"use client";

import { startTransition, useCallback, useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { Language } from "@/lib/records";
import { getSavedPrescription, listSavedPrescriptions, type DeviceSavedPrescription } from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import { stoppedOffline } from "../_nav/navigation";
import { saveLanguage, useSavedLanguage } from "../_store/language";
import { useDropRefusedCopy } from "../_photo/use-drop-refused-copy";
import * as api from "./scan-api";
import { flushPendingDeletes } from "./scan-flow/pending-deletes";
import { useExplain, useExplainAgain, type Explain } from "./scan-flow/use-explain";
import { useScanPoll } from "./scan-flow/use-poll";
import { useSavedCopies, useSavedItems } from "./scan-flow/use-saved-copies";
import { useUpload } from "./scan-flow/use-upload";
import { BLANK_VIEW, useScanView, type Show } from "./scan-flow/view";

export type { Photo, PhotoSource } from "./scan-flow/use-upload";
export type { ScanStatus } from "./scan-flow/view";

export type ScanFlowEvents = {
  /** A prescription is on its way: a file was accepted, or a saved one was found. */
  onStart: () => void;
  initialConversation?: api.ConversationResponse | null;
};

function initialScanFrom(initialConversation?: api.ConversationResponse | null): api.Scan | null {
  const newest = initialConversation?.scans[0];
  if (!initialConversation || !newest) return null;
  return {
    id: newest.id,
    secret: "",
    conversationId: initialConversation.id,
    hydrated: true,
  };
}

function initialViewFrom(initialConversation?: api.ConversationResponse | null) {
  const newest = initialConversation?.scans[0];
  if (!newest) return BLANK_VIEW;
  return {
    ...BLANK_VIEW,
    status: newest.status,
    summary: newest.summary,
    explanation:
      newest.status === "ready"
        ? {
            language: newest.language,
            summary: newest.explanationSummary ?? newest.summary ?? "",
            safetyLine: newest.safetyLine ?? "",
            medicines: newest.medicines,
            notSurePrescription: newest.notSurePrescription,
            partial: false,
            turns: newest.turns,
          }
        : null,
  };
}

export type ScanFlow = ReturnType<typeof useScanFlow>;

type Restore = {
  onStart: () => void;
  setScan: Dispatch<SetStateAction<api.Scan | null>>;
  setSavedItems: Dispatch<SetStateAction<DeviceSavedPrescription[]>>;
};

/** Brings back what a reload left, and catches up on deletions made offline. */
function useRestore({ onStart, setScan, setSavedItems }: Restore) {
  useEffect(() => {
    const urlId = api.urlScanId();
    const activeSaved = api.savedScan();
    const fromUrl = urlId
      ? (activeSaved?.id === urlId ? activeSaved : getSavedPrescription(urlId))
      : null;
    const restored = fromUrl
      ? {
          id: fromUrl.id,
          secret: fromUrl.secret,
          conversationId:
            activeSaved?.id === fromUrl.id ? activeSaved.conversationId : api.savedConversationId(),
        }
      : null;
    if (restored) api.saveScan(restored);
    startTransition(() => {
      if (restored) setScan(restored);
      setSavedItems(listSavedPrescriptions());
    });
    if (restored) onStart();
    void flushPendingDeletes();
    const onOnline = () => void flushPendingDeletes();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [onStart, setScan, setSavedItems]);
}

type Recovery = {
  scan: api.Scan | null;
  offlineOpened: boolean;
  show: Show;
  explain: Explain;
  restartPolling: () => void;
  keepPhotoAgain: (id: string) => void;
};

/** The ways on from a reading that stopped. */
function recovery({ scan, offlineOpened, show, explain, restartPolling, keepPhotoAgain }: Recovery) {
  async function retry() {
    if (!scan || stoppedOffline()) return;
    show({ error: null });
    try {
      await api.continueScan(scan, { retry: true });
      keepPhotoAgain(scan.id);
      show({ timedOut: false });
      restartPolling();
    } catch {
      show({ error: TEXT.app.retryFailed });
    }
  }

  async function readAnyway() {
    if (!scan || stoppedOffline()) return;
    show({ error: null });
    try {
      await api.continueScan(scan, { confirmed: true });
      keepPhotoAgain(scan.id);
      show({ status: "reading" });
      restartPolling();
    } catch {
      show({ error: TEXT.app.confirmFailed });
    }
  }

  /** Picks up again after the server could not be reached or the explanation failed. */
  function resume() {
    if (stoppedOffline()) return;
    show({ error: null });
    // A saved one is not polled, so only its explanation is asked for again.
    if (offlineOpened && scan) void explain(scan);
    else restartPolling();
  }

  return { retry, readAnyway, resume };
}

/** Leaves the open prescription. */
function useStartOver(generationRef: RefObject<number>, show: Show, clear: () => void) {
  return function startOver() {
    generationRef.current += 1;
    api.forgetScan();
    api.forgetConversationId();
    clear();
    show(BLANK_VIEW);
  };
}

/** One prescription, from the chosen file to its explanation. */
export function useScanFlow({ onStart, initialConversation }: ScanFlowEvents) {
  const [scan, setScan] = useState<api.Scan | null>(() => initialScanFrom(initialConversation));
  const [restart, setRestart] = useState(0);
  const { view, show } = useScanView(initialViewFrom(initialConversation));
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("duplicate") !== "1") return;
    url.searchParams.delete("duplicate");
    window.history.replaceState(window.history.state, "", url.toString());
    show({ duplicateNotice: TEXT.scan.duplicateToast });
  }, [show]);
  const chosenLanguage = useSavedLanguage();
  const language: Language = chosenLanguage ?? "en-IN";
  const { savedItems, setSavedItems } = useSavedItems();
  // Goes up on "new prescription", so late answers about the old one are dropped.
  const generationRef = useRef(0);

  useRestore({ onStart, setScan, setSavedItems });
  const { explain, fallBack } = useExplain({ show, generationRef, onSaved: setSavedItems });
  useExplainAgain({ chosenLanguage, scan, view, show, generationRef, explain });
  const onConversationId = useCallback((scanId: string, conversationId: string) => {
    setScan((prev) => {
      if (!prev || prev.id !== scanId || prev.conversationId === conversationId) return prev;
      const updated = { ...prev, conversationId };
      api.saveScan(updated);
      return updated;
    });
  }, []);
  useScanPoll({
    scan,
    offlineOpened: view.offlineOpened,
    restart,
    show,
    explain,
    fallBack,
    onSaved: setSavedItems,
    onConversationId,
  });
  const { uploading, photo, photos, choose, addPage, removePage, upload, keepPhotoAgain, dropPhoto } = useUpload({
    language,
    show,
    setScan,
    generationRef,
    onStart,
  });
  useDropRefusedCopy(scan?.id ?? null, view.status);
  const startOver = useStartOver(generationRef, show, () => {
    setScan(null);
    dropPhoto();
  });
  const saved = useSavedCopies({ scan, setScan, setSavedItems, show, generationRef, explain, dropPhoto, startOver });
  const restartPolling = () => setRestart((value) => value + 1);
  const clearDuplicateNotice = useCallback(() => show({ duplicateNotice: null }), [show]);

  return {
    ...view, scan, language, uploading, photo, photos, savedItems,
    setLanguage: saveLanguage, choose, addPage, removePage, clearDuplicateNotice, upload, startOver, ...saved,
    ...recovery({ scan, offlineOpened: view.offlineOpened, show, explain, restartPolling, keepPhotoAgain }),
  };
}
