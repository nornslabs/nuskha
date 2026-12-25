"use client";

import { createElement, type ComponentType } from "react";
import { Haze } from "@/components/design/Haze";
import { goToReading, useEntry } from "../_nav/navigation";
import type { ScreenId } from "../_nav/screens";
import { useKeepErrorClips } from "../_audio/error-clips";
import { useRemoveDuePhotos } from "../_photo/use-remove-due-photos";
import { useSavedLanguage } from "../_store/language";
import { useApplyTextSize } from "../_store/text-size";
import { AppContext } from "./app-context";
import { useBlockFileDrops } from "./use-file-drop";
import { useOfflineScreen } from "./use-offline-screen";
import { useScanFlow } from "./use-scan-flow";
import { PrescriptionPanel } from "./medicines/PrescriptionPanel";
import { SideMenu } from "./SideMenu";
import { useInstallOffer } from "./use-install-offer";
import { useMinWidth } from "./use-min-width";
import { useServiceWorker } from "./use-service-worker";

// Every file in _screens is the screen of that name. Adding one needs no change here.
const files = import.meta.glob<{ default: ComponentType }>("../_screens/*.tsx", { eager: true });
const SCREENS = new Map(
  Object.entries(files).map(([path, file]) => [path.slice(path.lastIndexOf("/") + 1, -".tsx".length), file.default]),
);

/** The screens that have the prescription panel beside them. Voice takes the whole area. */
const WITH_PANEL: readonly ScreenId[] = ["medicines", "answers"];

const FLOW_EVENTS = { onStart: goToReading };

/**
 * The whole app: one screen at a time, over one prescription flow. From 720 wide
 * the side menu sits beside it, and from 1100 the prescription panel is on the
 * other side. The screen keeps its place in the tree at every
 * width, so it is never drawn afresh and resizing or rotating loses nothing (R8.10).
 */
export function App({ start }: { start: ScreenId }) {
  const entry = useEntry(start);
  const flow = useScanFlow(FLOW_EVENTS);
  const language = useSavedLanguage();
  const wide = useMinWidth("tablet");
  const large = useMinWidth("large");
  useApplyTextSize();
  useBlockFileDrops();
  useOfflineScreen();
  useServiceWorker();
  useRemoveDuePhotos();
  useKeepErrorClips(flow.language);

  // A first visit starts with the language, unless the test menu asked for another screen.
  const firstVisit = language === null && entry.screen !== "test-menu" && !entry.data.test;
  const screen = SCREENS.get(firstVisit ? "language" : entry.screen) ?? SCREENS.get("home")!;
  const atHome = entry.screen === "home" && !entry.sheet && !entry.data.test && !firstVisit;
  // A reading on its way is not finished, and a saved copy is one that was.
  const reading = flow.uploading || (flow.scan !== null && !flow.explanation);
  const finished = flow.explanation !== null || flow.savedItems.length > 0;
  useInstallOffer(atHome && !reading && finished);

  return (
    <AppContext value={{ entry, flow }}>
      <div className="flex flex-1">
        {/* A first visit has only the language to choose, so nowhere else to go. */}
        {wide && language !== undefined && !firstVisit && <SideMenu />}
        {/* The main area. A phone's column is narrow; wider screens give each screen all of it. */}
        <div data-main className="relative isolate mx-auto flex w-full min-w-0 max-w-md flex-1 flex-col tablet:max-w-none">
          {/* Until the phone says whether a language is saved, only the background. */}
          {language === undefined ? <Haze /> : createElement(screen)}
        </div>
        {large && !firstVisit && WITH_PANEL.includes(entry.screen) && <PrescriptionPanel />}
      </div>
    </AppContext>
  );
}
