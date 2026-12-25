// What is saved on this phone: opening, naming and deleting it.
import { useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { deleteClips } from "@/lib/saved/clip-store";
import {
  clearSavedPrescriptions,
  listSavedPrescriptions,
  needsExplaining,
  removeSavedPrescription,
  setSavedPerson,
  type DeviceSavedPrescription,
} from "@/lib/saved/device-store";
import { deletePhotos } from "@/lib/saved/photo-store";
import { TEXT } from "@/lib/text";
import { hydrateTurns } from "../../_store/conversation";
import { savedLanguage } from "../../_store/language";
import { hydratePrefs } from "../../_store/prefs";
import * as api from "../scan-api";
import { explanationOf } from "./device-copy";
import { deleteFromServer } from "./pending-deletes";
import type { Explain } from "./use-explain";
import { BLANK_VIEW, type Show } from "./view";

/** The list, newest first. */
export function useSavedItems() {
  const [savedItems, setSavedItems] = useState<DeviceSavedPrescription[]>([]);
  return { savedItems, setSavedItems };
}

type Needs = {
  scan: api.Scan | null;
  setScan: Dispatch<SetStateAction<api.Scan | null>>;
  setSavedItems: Dispatch<SetStateAction<DeviceSavedPrescription[]>>;
  show: Show;
  generationRef: RefObject<number>;
  explain: Explain;
  dropPhoto: () => void;
  startOver: () => void;
};

export function useSavedCopies(needs: Needs) {
  const { scan, setScan, setSavedItems, show, generationRef, explain, dropPhoto, startOver } = needs;

  function openSaved(item: DeviceSavedPrescription) {
    generationRef.current += 1;
    const asked = generationRef.current;
    if (item.conversationId && !item.secret) {
      const opened = { id: item.id, secret: "", conversationId: item.conversationId };
      api.saveScan(opened);
      setScan(opened);
      dropPhoto();
      show({
        ...BLANK_VIEW,
        offlineOpened: true,
        status: "ready",
        summary: item.summary,
        explanation: explanationOf(item),
      });
      void api
        .fetchConversation(item.conversationId)
        .then((data) => {
          if (generationRef.current !== asked) return;
          if (data.prefs) hydratePrefs(data.prefs, Boolean(data.hasSavedPrefs));
          const newest = data.scans[0];
          if (!newest) return;
          hydrateTurns(newest.id, newest.turns, newest.language);
          show({
            ...BLANK_VIEW,
            offlineOpened: true,
            status: newest.status,
            summary: newest.summary,
            explanation:
              newest.status === "ready"
                ? {
                    language: newest.language,
                    summary: newest.explanationSummary ?? newest.summary ?? "",
                    safetyLine: newest.safetyLine ?? TEXT.safetyLine,
                    medicines: newest.medicines,
                    notSurePrescription: newest.notSurePrescription,
                    partial: false,
                    turns: newest.turns,
                  }
                : null,
          });
        })
        .catch(() => {
          // Keep preview loaded from the list summary if offline.
        });
      return;
    }
    const opened = { id: item.id, secret: item.secret, conversationId: item.conversationId ?? null };
    const outdated = needsExplaining(item, savedLanguage());
    api.saveScan(opened);
    setScan(opened);
    dropPhoto();
    show({
      ...BLANK_VIEW,
      offlineOpened: true,
      status: "ready",
      summary: item.summary,
      explanation: outdated ? null : explanationOf(item),
    });
    if (outdated) void explain(opened);
  }

  /** Who a saved prescription is for (R7.3). */
  function renameSaved(id: string, person: string) {
    setSavedPerson(id, person);
    setSavedItems(listSavedPrescriptions());
  }

  async function deleteSaved(item: DeviceSavedPrescription) {
    removeSavedPrescription(item.id);
    void deleteClips(item.id);
    void deletePhotos(item.id);
    setSavedItems(listSavedPrescriptions());
    // It may be on screen, or be the one a reload would bring back.
    if (scan?.id === item.id) startOver();
    else if (api.savedScan()?.id === item.id) api.forgetScan();
    if (item.secret) await deleteFromServer(item);
  }

  async function deleteAllSaved() {
    // The one being read is not on the list yet, but the server has it.
    const open = [scan, api.savedScan()].filter((found) => found !== null);
    const all = new Map([...open, ...listSavedPrescriptions()].map((item) => [item.id, item]));
    clearSavedPrescriptions();
    void deleteClips();
    void deletePhotos();
    setSavedItems([]);
    startOver();
    for (const item of all.values()) {
      if (item.secret) await deleteFromServer(item);
    }
  }

  return { openSaved, renameSaved, deleteSaved, deleteAllSaved };
}
