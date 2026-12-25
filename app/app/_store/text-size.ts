"use client";

import { useLayoutEffect } from "react";
import { setTextSize, TEXT_SIZES, type TextSize } from "@/lib/design/text-size";
import { persisted } from "./persisted";

const store = persisted("nuskha.text-size.v1", TEXT_SIZES);

export const saveTextSize = store.save;
export const useSavedTextSize = (): TextSize => store.useStored() ?? "medium";

/** Puts the saved size on the page, before it is painted. The app calls this once. */
export function useApplyTextSize() {
  const saved = store.useStored();
  useLayoutEffect(() => {
    if (saved !== undefined) setTextSize(saved ?? "medium");
  }, [saved]);
}
