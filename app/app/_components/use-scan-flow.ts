"use client";

import { startTransition, useCallback, useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { Language } from "@/lib/records";
import { getSavedPrescription, listSavedPrescriptions, type DeviceSavedPrescription } from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import { stoppedOffline } from "../_nav/navigation";
import { hydrateTurns } from "../_store/conversation";
import { ensurePrefsLoaded, hydratePrefs } from "../_store/prefs";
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
};

export type ScanFlow = ReturnType<typeof useScanFlow>;

type Restore = {
  conversationId?: string | null;
  onStart: () => void;
  setScan: Dispatch<SetStateAction<api.Scan | null>>;
  show: Show;
  setSavedItems: Dispatch<SetStateAction<DeviceSavedPrescription[]>>;
};

/** Loads prefs, the session's conversation list, and any `/conversations/[id]` from the DB. */
function useRestore({ conversationId, onStart, setScan, show, setSavedItems }: Restore) {
  useEffect(() => {
    let active = true;
    void ensurePrefsLoaded();

    const targetConvId = conversationId ?? api.urlConversationId();
    if (targetConvId) {
      void api
        .fetchConversation(targetConvId, api.savedScan()?.secret)
        .then((data) => {
          if (!active) return;
          if (data.prefs) hydratePrefs(data.prefs, Boolean(data.hasSavedPrefs));
          const newest = data.scans[0];
          if (!newest) return;
          const opened: api.Scan = {
            id: newest.id,
            secret: api.savedScan()?.id === newest.id ? api.savedScan()!.secret : "",
            conversationId: data.id,
          };
          hydrateTurns(newest.id, newest.turns, newest.language);
          setScan(opened);
          if (newest.status === "ready") {
            show({
              status: "ready",
              summary: newest.summary,
              timedOut: false,
              offlineOpened: true,
              explanation: {
                language: newest.language,
                summary: newest.explanationSummary ?? newest.summary ?? "",
                safetyLine: newest.safetyLine ?? TEXT.safetyLine,
                medicines: newest.medicines,
                notSurePrescription: newest.notSurePrescription,
                partial: false,
                turns: newest.turns,
              },
            });
          } else {
            show({ status: newest.status, summary: newest.summary, timedOut: false });
          }
          onStart();
        })
        .catch(() => {
          if (active) show({ error: TEXT.app.scanUnavailable });
        });
    } else {
      const urlId = api.urlScanId();
      const activeSaved = api.savedScan();
      const fromUrl = urlId
        ? (activeSaved?.id === urlId ? activeSaved : getSavedPrescription(urlId))
        : null;
      const restored = fromUrl
        ? {
            id: fromUrl.id,
            secret: fromUrl.secret,
            conversationId: activeSaved?.id === fromUrl.id ? activeSaved.conversationId : null,
          }
        : null;
      startTransition(() => {
        if (restored) setScan(restored);
        setSavedItems(listSavedPrescriptions());
      });
      if (restored) onStart();
    }

    // Load the visitor's conversation list from the DB (scoped by httpOnly session cookie).
    void api
      .fetchConversations()
      .then((conversations) => {
        if (!active) return;
        const dbItems: DeviceSavedPrescription[] = conversations
          .filter((c): c is api.ConversationSummary & { latestScan: NonNullable<api.ConversationSummary["latestScan"]> } =>
            c.latestScan !== null,
          )
          .map((c) => ({
            id: c.latestScan.id,
            secret: "",
            conversationId: c.id,
            createdAt: c.latestScan.createdAt,
            person: c.latestScan.person,
            language: c.latestScan.language,
            summary: c.latestScan.summary,
            safetyLine: c.latestScan.safetyLine ?? TEXT.safetyLine,
            medicines: c.latestScan.medicines,
            clips: {},
            messages: [],
            notSurePrescription: c.latestScan.notSurePrescription,
          }));
        setSavedItems(dbItems);
      })
      .catch(() => {
        // Offline or unavailable: keep empty/in-memory list.
      });

    void flushPendingDeletes();
    const onOnline = () => void flushPendingDeletes();
    window.addEventListener("online", onOnline);
    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
    };
  }, [conversationId, onStart, setScan, show, setSavedItems]);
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
    clear();
    show(BLANK_VIEW);
  };
}

/** One prescription, from the chosen file to its explanation. */
export function useScanFlow({ onStart, conversationId }: ScanFlowEvents & { conversationId?: string | null }) {
  const [scan, setScan] = useState<api.Scan | null>(null);
  const [restart, setRestart] = useState(0);
  const { view, show } = useScanView();
  const chosenLanguage = useSavedLanguage();
  const language: Language = chosenLanguage ?? "en-IN";
  const { savedItems, setSavedItems } = useSavedItems();
  // Goes up on "new prescription", so late answers about the old one are dropped.
  const generationRef = useRef(0);

  useRestore({ conversationId, onStart, setScan, show, setSavedItems });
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
  const { uploading, photo, choose, upload, keepPhotoAgain, dropPhoto } = useUpload({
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

  return {
    ...view, scan, language, uploading, photo, savedItems,
    setLanguage: saveLanguage, choose, upload, startOver, ...saved,
    ...recovery({ scan, offlineOpened: view.offlineOpened, show, explain, restartPolling, keepPhotoAgain }),
  };
}
