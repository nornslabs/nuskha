// What is saved on this phone: opening, naming and deleting it.
import { useEffect, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { SavedPrescription } from "@/lib/records";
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
import { savedLanguage } from "../../_store/language";
import * as api from "../scan-api";
import { explanationOf } from "./device-copy";
import { deleteFromServer } from "./pending-deletes";
import type { Explain } from "./use-explain";
import { BLANK_VIEW, type Show } from "./view";

function fromServerPrescription(rx: SavedPrescription): DeviceSavedPrescription {
  return {
    id: rx.id,
    secret: "",
    conversationId: rx.conversationId ?? null,
    createdAt: rx.createdAt,
    person: rx.person,
    language: rx.language,
    summary: rx.explanationSummary ?? rx.summary,
    safetyLine: rx.safetyLine ?? "",
    medicines: rx.medicines,
    clips: {},
    messages: rx.messages,
    notSurePrescription: rx.notSurePrescription,
  };
}

let conversationsInFlight: { at: number; promise: Promise<{ prescriptions?: SavedPrescription[] } | null> } | null = null;

function fetchSavedConversations() {
  const now = Date.now();
  if (conversationsInFlight && now - conversationsInFlight.at < 5_000) {
    return conversationsInFlight.promise;
  }
  const promise = fetch("/api/conversations")
    .then((res) => (res.ok ? (res.json() as Promise<{ prescriptions?: SavedPrescription[] }>) : null))
    .catch(() => null);
  conversationsInFlight = { at: now, promise };
  return promise;
}

/** The list, newest first, hydrated from the database. */
export function useSavedItems() {
  const [savedItems, setSavedItems] = useState<DeviceSavedPrescription[]>([]);

  useEffect(() => {
    let active = true;
    void fetchSavedConversations()
      .then((data) => {
        if (!active || !data?.prescriptions) return;
        const fromDb = data.prescriptions.map(fromServerPrescription);
        setSavedItems((local) => {
          const byId = new Map(fromDb.map((item) => [item.id, item]));
          for (const item of local) {
            if (!byId.has(item.id)) byId.set(item.id, item);
            else if (item.secret) byId.set(item.id, { ...byId.get(item.id)!, ...item });
          }
          return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
    const opened = {
      id: item.id,
      secret: item.secret,
      conversationId: item.conversationId ?? null,
      hydrated: true,
    };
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
    await deleteFromServer(item);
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
    for (const item of all.values()) await deleteFromServer(item);
  }

  return { openSaved, renameSaved, deleteSaved, deleteAllSaved };
}
