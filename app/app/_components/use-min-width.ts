"use client";

import { useCallback, useSyncExternalStore } from "react";

/** The `tablet:` and `large:` breakpoints of app/globals.css (see the list there), for what is drawn only when wide. */
const WIDTHS = { tablet: "(min-width: 45rem)", large: "(min-width: 68.75rem)" } as const;

/**
 * Whether the window is at least this wide. For things a narrower screen must not
 * have in the page at all; for looks alone, use the CSS breakpoint.
 */
export function useMinWidth(width: keyof typeof WIDTHS): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const query = window.matchMedia(WIDTHS[width]);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    [width],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(WIDTHS[width]).matches, () => false);
}
