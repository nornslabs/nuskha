"use client";

import { useLayoutEffect } from "react";
import { setTextSize, type TextSize } from "@/lib/design/text-size";
import { updatePrefs, usePrefsSnapshot } from "./prefs";

export const saveTextSize = (textSize: TextSize) => updatePrefs({ textSize });
export const useSavedTextSize = (): TextSize => usePrefsSnapshot().prefs.textSize;

/** Puts the saved size on the page, before it is painted. The app calls this once. */
export function useApplyTextSize() {
  const { loaded, prefs } = usePrefsSnapshot();
  useLayoutEffect(() => {
    if (loaded) setTextSize(prefs.textSize);
  }, [loaded, prefs.textSize]);
}
