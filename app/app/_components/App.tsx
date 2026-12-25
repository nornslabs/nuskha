"use client";

import { createElement, type ComponentType } from "react";
import { Haze } from "@/components/design/Haze";
import { goToReading, useEntry } from "../_nav/navigation";
import type { ScreenId } from "../_nav/screens";
import { useKeepErrorClips } from "../_audio/error-clips";
import { useSavedLanguage } from "../_store/language";
import { useApplyTextSize } from "../_store/text-size";
import { AppContext } from "./app-context";
import { useOfflineScreen } from "./use-offline-screen";
import { useScanFlow } from "./use-scan-flow";
import { useServiceWorker } from "./use-service-worker";

// Every file in _screens is the screen of that name. Adding one needs no change here.
const files = import.meta.glob<{ default: ComponentType }>("../_screens/*.tsx", { eager: true });
const SCREENS = new Map(
  Object.entries(files).map(([path, file]) => [path.slice(path.lastIndexOf("/") + 1, -".tsx".length), file.default]),
);

const FLOW_EVENTS = { onStart: goToReading };

/** The whole phone app: one screen at a time, over one prescription flow. */
export function App({ start }: { start: ScreenId }) {
  const entry = useEntry(start);
  const flow = useScanFlow(FLOW_EVENTS);
  const language = useSavedLanguage();
  useApplyTextSize();
  useOfflineScreen();
  useServiceWorker();
  useKeepErrorClips(flow.language);

  // A first visit starts with the language, unless the test menu asked for another screen.
  const firstVisit = language === null && entry.screen !== "test-menu" && !entry.data.test;
  const screen = SCREENS.get(firstVisit ? "language" : entry.screen) ?? SCREENS.get("home")!;

  return (
    <AppContext value={{ entry, flow }}>
      <div className="relative isolate mx-auto flex w-full max-w-md flex-1 flex-col">
        {/* Until the phone says whether a language is saved, only the background. */}
        {language === undefined ? <Haze /> : createElement(screen)}
      </div>
    </AppContext>
  );
}
