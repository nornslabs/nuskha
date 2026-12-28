// What is on screen for the current prescription, changed as one object.
import { useCallback, useState } from "react";
import type { Language } from "@/lib/records";
import type * as api from "../scan-api";

export type ScanStatus = api.ScanResponse["status"] | "idle";

export type ScanView = {
  status: ScanStatus;
  summary: string | null;
  explanation: api.Explanation | null;
  /** Written, and the audio is being recorded. The explanation is kept back until then. */
  recording: boolean;
  timedOut: boolean;
  error: string | null;
  /** An outdated copy's language, when it cannot be explained again now. */
  savedIn: Language | null;
  /** The file did not get there. */
  uploadFailed: boolean;
  /** A saved one is shown from the phone, without asking the server. */
  offlineOpened: boolean;
  pages: api.ScanPageSummary[];
  duplicateNotice: string | null;
  /** Target language while re-explaining an open prescription inline. */
  translatingTo: Language | null;
  /** Error from an inline language translation, keeping the previous explanation visible. */
  translateError: { language: Language; message: string } | null;
};

export const BLANK_VIEW: ScanView = {
  status: "idle",
  summary: null,
  explanation: null,
  recording: false,
  timedOut: false,
  error: null,
  savedIn: null,
  uploadFailed: false,
  offlineOpened: false,
  pages: [],
  duplicateNotice: null,
  translatingTo: null,
  translateError: null,
};

export type Show = (change: Partial<ScanView>) => void;

export function useScanView(initial: ScanView = BLANK_VIEW) {
  const [view, setView] = useState(initial);
  const show: Show = useCallback((change) => setView((old) => ({ ...old, ...change })), []);
  return { view, show };
}
