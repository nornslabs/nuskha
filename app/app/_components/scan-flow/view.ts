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
  /** The saved copy's language, when it is another one and cannot be explained again now. */
  savedIn: Language | null;
  /** The file did not get there. */
  uploadFailed: boolean;
  /** A saved one is shown from the phone, without asking the server. */
  offlineOpened: boolean;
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
};

export type Show = (change: Partial<ScanView>) => void;

export function useScanView() {
  const [view, setView] = useState(BLANK_VIEW);
  const show: Show = useCallback((change) => setView((old) => ({ ...old, ...change })), []);
  return { view, show };
}
