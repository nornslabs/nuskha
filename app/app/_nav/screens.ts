import type { SavedPrescription } from "@/lib/records";

/** Every full screen. `_screens/<id>.tsx` draws it; until that file exists, Home is shown. */
export type ScreenId =
  | "language"
  | "home"
  | "check-photo"
  | "reading"
  | "not-prescription"
  | "medicines"
  | "voice"
  | "answers"
  | "saved"
  | "care"
  | "settings"
  | "privacy"
  | "mic-off"
  | "offline"
  | "problem"
  | "install"
  | "test-menu";

/** The sheets that slide over a screen. */
export type SheetId = "language" | "medicine" | "share" | "delete" | "read-anyway" | "camera" | "tools";

/**
 * What a screen is shown with, kept in the history entry, so it must be plain
 * data. It is handed on to the next screen unless that one is given its own.
 * A screen with no `prescription` here shows the real one.
 */
export type ScreenData = {
  /** Opened from the test menu. */
  test?: boolean;
  prescription?: SavedPrescription;
  /** `prescription` is a ready-made result, marked "Demo" (R10.5). */
  demo?: boolean;
  /** The saved prescriptions, newest first. */
  saved?: readonly SavedPrescription[];
  /** The saved prescription the delete sheet asks about. */
  deleting?: string;
  /** Which medicine the medicine sheet shows. */
  medicine?: number;
  /** A screen's extra state, such as "audio-loading". */
  variant?: string;
  /** The screen Ask by voice was opened from. None from the test menu. */
  askedFrom?: ScreenId;
};

export type Entry = {
  screen: ScreenId;
  sheet: SheetId | null;
  data: ScreenData;
  /** How many screens and sheets Back can close before leaving the app. */
  depth: number;
};
