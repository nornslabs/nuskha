"use client";

// Screens and sheets are browser history entries on one route, so Back closes a
// sheet, then goes back one screen, and the app's state stays mounted (R3.13).
import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Entry, ScreenData, ScreenId, SheetId } from "./screens";

const listeners = new Set<() => void>();
let current: Entry | null = null;
/** While set, Back may not go below this depth. */
let heldDepth: number | null = null;
/** A sheet's Back is on its way, so it must not be asked for twice. */
let closingSheet = false;
/** What closeSheetThen was asked to do once the sheet's Back has arrived. */
let afterClose: (() => void) | null = null;

// Next keeps its own values in history.state, so ours sit beside them.
const stored = (): Entry | null => window.history.state?.nuskha ?? null;
const emit = () => listeners.forEach((listener) => listener());

const rootEntry = (screen: ScreenId): Entry => ({ screen, sheet: null, data: {}, depth: 0 });

function onPopState() {
  closingSheet = false;
  const next = stored();
  const depth = next?.depth ?? 0;
  if (heldDepth !== null && depth < heldDepth) return window.history.go(heldDepth - depth);
  current = next;
  emit();
  const then = afterClose;
  afterClose = null;
  then?.();
}

function subscribe(onChange: () => void) {
  if (listeners.size === 0) {
    current = stored();
    window.addEventListener("popstate", onPopState);
  }
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("popstate", onPopState);
  };
}

/** The screens a ready-made result is shown on. It goes no further than these. */
const DEMO_SCREENS: readonly ScreenId[] = ["medicines", "not-prescription"];

/** What the next screen is handed: a ready-made result is left behind on the way to any other. */
function carried(data: ScreenData, to: ScreenId): ScreenData {
  if (!data.demo || DEMO_SCREENS.includes(to)) return data;
  return { ...data, demo: undefined, prescription: undefined, medicine: undefined };
}

function push(change: Partial<Entry>, data: ScreenData = {}) {
  const from = current ?? stored() ?? rootEntry("home");
  current = { ...from, sheet: null, ...change, data: { ...carried(from.data, change.screen ?? from.screen), ...data }, depth: from.depth + 1 };
  window.history.pushState({ ...window.history.state, nuskha: current }, "");
  emit();
}

function replace(change: Partial<Entry>, data: ScreenData = {}) {
  const from = current ?? stored() ?? rootEntry("home");
  current = { ...from, sheet: null, ...change, data: { ...carried(from.data, change.screen ?? from.screen), ...data } };
  window.history.replaceState({ ...window.history.state, nuskha: current }, "");
  emit();
}

/** Shows Check the photo for a newly chosen file, or R3.8 when the camera is off. */
export function showPhoto(variant?: "camera-refused") {
  // A chosen file is real, even if the screen it was chosen on came from the test menu.
  const data: ScreenData = variant
    ? { variant }
    : { variant: undefined, test: undefined, prescription: undefined, saved: undefined };
  const from = stored()?.screen;
  // A retake takes the refused photo's place, so Back does not return to it.
  if (from === "check-photo" || from === "not-prescription") replace({ screen: "check-photo" }, data);
  else push({ screen: "check-photo" }, data);
}

export function navigate(screen: ScreenId, data?: ScreenData, sheet: SheetId | null = null) {
  push({ screen, sheet }, data);
}

/** Shows another screen in place of this one, so Back skips the one replaced. */
export function replaceScreen(screen: ScreenId, data?: ScreenData) {
  replace({ screen }, data);
}

/** Shows Offline over the screen the connection was lost on. */
export function showOffline() {
  if (stored()?.screen !== "offline") navigate("offline");
}

/** For what needs a connection: true when there is none, and Offline is shown (R8.17). */
export function stoppedOffline() {
  if (navigator.onLine) return false;
  showOffline();
  return true;
}

/** Opens Ask by voice, remembering the screen it was asked from. */
export function askByVoice() {
  if (stoppedOffline()) return;
  navigate("voice", { askedFrom: stored()?.screen ?? "home" });
}

/** Back to the first screen: Home, or the test menu. */
export function goToStart() {
  heldDepth = null;
  const depth = stored()?.depth ?? 0;
  if (depth > 0) window.history.go(-depth);
}

export function goBack() {
  window.history.back();
}

/** A prescription is on its way, so Home gives way to the Reading screen. */
export function goToReading() {
  const screen = stored()?.screen ?? "home";
  // Replaced, so Back from a finished reading does not return to the photo.
  if (screen === "check-photo") replaceScreen("reading");
  else if (
    screen === "home" &&
    (window.location.pathname === "/app" || window.location.pathname.startsWith("/conversations/"))
  ) {
    navigate("reading");
  }
}

/** The history entry on screen. `start` is the screen under all the others. */
export function useEntry(start: ScreenId): Entry {
  const entry = useSyncExternalStore(subscribe, () => current ?? stored(), () => null);
  return entry ?? rootEntry(start);
}

/** While `active`, Back stays on this screen. Its sheets still close. */
export function useHoldBack(active: boolean) {
  useEffect(() => {
    if (!active) return;
    // A sheet that is on its way out is not the screen to hold.
    heldDepth = (stored()?.depth ?? 0) - (closingSheet ? 1 : 0);
    return () => {
      heldDepth = null;
    };
  }, [active]);
}

/**
 * Closes the open sheet, then goes on. History moves late, so a screen shown
 * straight away would be undone by the sheet's own Back.
 */
export function closeSheetThen(then: () => void) {
  if (closingSheet || !stored()?.sheet) return;
  closingSheet = true;
  afterClose = then;
  window.history.back();
}

/** Opens and closes one sheet. Back closes it too. */
export function useSheet(id: SheetId) {
  const open = useSyncExternalStore(subscribe, () => (current ?? stored())?.sheet === id, () => false);
  const show = useCallback(
    (data?: ScreenData) => push({ sheet: id }, data),
    [id],
  );
  const close = useCallback(() => {
    // Already closed, by Back: the sheet's own close event arrives afterwards.
    // Or closing: history moves late, so a second ask, as after a delete, can come first.
    if (closingSheet || stored()?.sheet !== id) return;
    closingSheet = true;
    window.history.back();
  }, [id]);
  return { open, show, close };
}
