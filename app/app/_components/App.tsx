"use client";

import { useEffect, createElement, type ComponentType } from "react";
import { Haze } from "@/components/design/Haze";
import { TEXT } from "@/lib/text";
import { goToReading, useEntry } from "../_nav/navigation";
import type { ScreenId } from "../_nav/screens";
import { useKeepErrorClips } from "../_audio/error-clips";
import { useFillSavedAudio } from "../_audio/use-fill-saved-audio";
import { useRemoveDuePhotos } from "../_photo/use-remove-due-photos";
import { hydrateAnswerMode, type AnswerMode } from "../_store/answer-mode";
import { hydrateLanguage, useSavedLanguage } from "../_store/language";
import { hydratePhoneStatus, usePhoneStatus, type PhoneStatus } from "../_store/phones";
import { useApplyTextSize } from "../_store/text-size";
import { AppContext } from "./app-context";
import { PhoneOnboarding } from "./PhoneOnboarding";
import type { ConversationResponse } from "./scan-api";
import { useBlockFileDrops } from "./use-file-drop";
import { useOfflineScreen } from "./use-offline-screen";
import { useScanFlow } from "./use-scan-flow";
import { PrescriptionPanel } from "./medicines/PrescriptionPanel";
import { SideMenu } from "./SideMenu";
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
export function App({
  start,
  account = null,
  initialLanguage = null,
  initialAnswerMode = "voice",
  initialPhoneStatus = null,
  initialConversation = null,
  agentEnabled = false,
}: {
  start: ScreenId;
  /** The id of the signed-in user. */
  account?: string | null;
  initialLanguage?: string | null;
  initialAnswerMode?: AnswerMode;
  initialPhoneStatus?: PhoneStatus | null;
  initialConversation?: ConversationResponse | null;
  /** Whether the agent answers questions, which takes longer than V1. */
  agentEnabled?: boolean;
}) {
  useEffect(() => {
    hydrateLanguage(initialLanguage);
    hydrateAnswerMode(initialAnswerMode);
    hydratePhoneStatus(initialPhoneStatus);
  }, [initialLanguage, initialAnswerMode, initialPhoneStatus]);

  const entry = useEntry(start);
  const flow = useScanFlow({ ...FLOW_EVENTS, account, initialConversation });
  const language = useSavedLanguage();
  const phoneStatus = usePhoneStatus();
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
  // Signed-in users who have not completed phone onboarding see it once (zero extra GET calls).
  const needsPhoneOnboarding =
    account !== null &&
    initialPhoneStatus !== null &&
    !phoneStatus.onboarded &&
    !firstVisit &&
    entry.screen !== "test-menu" &&
    !entry.data.test;
  // Its own explanation on screen, not a test-menu sample.
  const reading = entry.screen === "medicines" && !entry.data.prescription && flow.explanation !== null;
  useFillSavedAudio(reading && !needsPhoneOnboarding ? (flow.scan?.id ?? null) : null);

  const clearDuplicateNotice = flow.clearDuplicateNotice;
  useEffect(() => {
    if (!flow.duplicateNotice) return;
    const timer = window.setTimeout(clearDuplicateNotice, 4_000);
    return () => window.clearTimeout(timer);
  }, [flow.duplicateNotice, clearDuplicateNotice]);

  if (needsPhoneOnboarding) {
    return (
      <PhoneOnboarding
        onDone={() => {
          // Store already updated with onboarded: true; re-render shows main app.
        }}
      />
    );
  }
  const screen = SCREENS.get(firstVisit ? "language" : entry.screen) ?? SCREENS.get("home")!;

  return (
    <AppContext value={{ entry, flow, isSignedIn: account !== null, initialConversation, agentEnabled }}>
      {flow.duplicateNotice && (
        <div
          role="status"
          className="fixed top-[calc(env(safe-area-inset-top)+4rem)] left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-2xl border border-hairline bg-card px-4 py-2.5 text-label shadow-md"
        >
          <span>{flow.duplicateNotice}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={flow.clearDuplicateNotice}
            className="text-ink-secondary hover:text-ink"
          >
            {TEXT.scan.dismissSymbol}
          </button>
        </div>
      )}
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
