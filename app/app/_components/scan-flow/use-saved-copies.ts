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
import { forgetLabels, labelsNewerThan, labelPrescription, waitingLabels, type Labels } from "./person-labels";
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

type ServerList = {
  prescriptions: SavedPrescription[];
  /** Names the server had not been told when it was asked. */
  waiting: Labels;
  askedAt: number;
};

let conversationsInFlight: { at: number; promise: Promise<ServerList | null> } | null = null;

async function askForList(askedAt: number): Promise<ServerList | null> {
  const waiting = await waitingLabels();
  const response = await fetch("/api/conversations");
  if (!response.ok) return null;
  const { prescriptions } = (await response.json()) as { prescriptions?: SavedPrescription[] };
  return prescriptions ? { prescriptions, waiting, askedAt } : null;
}

function fetchSavedConversations() {
  const now = Date.now();
  if (conversationsInFlight && now - conversationsInFlight.at < 5_000) {
    return conversationsInFlight.promise;
  }
  const promise = askForList(now).catch(() => null);
  conversationsInFlight = { at: now, promise };
  return promise;
}

const newestFirst = (items: Iterable<DeviceSavedPrescription>) =>
  [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/**
 * The server's list with the device's copies. The device's copy wins, except for
 * who it is for: `fromDb` already has that right.
 */
function mergeLists(fromDb: DeviceSavedPrescription[], local: DeviceSavedPrescription[]): DeviceSavedPrescription[] {
  const byId = new Map(fromDb.map((item) => [item.id, item]));
  for (const item of local) {
    const known = byId.get(item.id);
    if (!known) byId.set(item.id, item);
    else if (item.secret) byId.set(item.id, { ...known, ...item, person: known.person });
  }
  return newestFirst(byId.values());
}

/** Puts the device's new copies on the list, which may hold more than the device does. */
export function withCopies(items: DeviceSavedPrescription[], copies: DeviceSavedPrescription[]) {
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const copy of copies) {
    const listed = byId.get(copy.id);
    if (!listed) {
      byId.set(copy.id, copy);
      continue;
    }
    const { person, createdAt } = listed;
    byId.set(copy.id, { ...copy, person, createdAt, conversationId: copy.conversationId ?? listed.conversationId });
  }
  return newestFirst(byId.values());
}

/** The list, newest first, hydrated from the database. */
export function useSavedItems() {
  const [savedItems, setSavedItems] = useState<DeviceSavedPrescription[]>([]);

  useEffect(() => {
    let active = true;
    void fetchSavedConversations()
      .then((data) => {
        if (!active || !data) return;
        // The server's name is the right one, unless a newer choice has yet to reach it.
        const newer: Labels = new Map([...data.waiting, ...labelsNewerThan(data.askedAt)]);
        const fromDb = data.prescriptions
          .map(fromServerPrescription)
          .map((item) => ({ ...item, person: newer.get(item.id) ?? item.person }));
        // On the device's copies too, which the list starts from next time.
        for (const { id, person } of fromDb) setSavedPerson(id, person);
        setSavedItems((local) => mergeLists(fromDb, local));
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

  /** Who a saved prescription is for (R7.3): here at once, and on the server as soon as it can be (R12.45). */
  function renameSaved(id: string, person: string, typing: boolean) {
    setSavedPerson(id, person);
    setSavedItems((items) => items.map((item) => (item.id === id ? { ...item, person } : item)));
    labelPrescription(id, person, typing);
  }

  async function deleteSaved(item: DeviceSavedPrescription) {
    removeSavedPrescription(item.id);
    forgetLabels(item.id);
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
    forgetLabels();
    void deleteClips();
    void deletePhotos();
    setSavedItems([]);
    startOver();
    for (const item of all.values()) await deleteFromServer(item);
  }

  return { openSaved, renameSaved, deleteSaved, deleteAllSaved };
}
