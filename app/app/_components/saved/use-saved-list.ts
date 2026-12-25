"use client";

import { useState } from "react";
import type { SavedPrescription } from "@/lib/records";
import { navigate, replaceScreen } from "../../_nav/navigation";
import { savedSample } from "../../_sample/prescriptions";
import { useApp } from "../app-context";
import { forgetPrescription } from "../forget-prescription";
import { toListItem } from "./from-device";

/** The phone's own list. A test-menu state shows a sample one instead, which deleting only hides. */
export function useSavedList(now: Date) {
  const { entry, flow } = useApp();
  const sample = entry.data.saved ?? (entry.data.test ? savedSample(now) : null);
  const [hidden, setHidden] = useState<readonly string[]>([]);
  const list = sample ? sample.filter(({ id }) => !hidden.includes(id)) : flow.savedItems.map(toListItem);
  // From one prescription to another, Back gets no extra step.
  const go = entry.screen === "medicines" ? replaceScreen : navigate;

  function open(prescription: SavedPrescription) {
    if (sample) return go("medicines", { prescription });
    const item = flow.savedItems.find(({ id }) => id === prescription.id);
    if (!item) return;
    // The one already open stays as it is, photo and all.
    if (flow.scan?.id !== item.id || !flow.explanation) flow.openSaved(item);
    go("medicines", { test: undefined, saved: undefined, prescription: undefined, demo: undefined });
  }

  function remove({ id }: SavedPrescription) {
    const item = flow.savedItems.find((saved) => saved.id === id);
    if (sample) setHidden((ids) => [...ids, id]);
    else if (item) void flow.deleteSaved(item);
    forgetPrescription(id);
  }

  return { list, open, remove };
}
