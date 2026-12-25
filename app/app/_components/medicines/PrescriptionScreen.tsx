"use client";

// What the screens about one prescription share: its header, the safety line and
// the message box, and which prescription they show.
import type { ComponentType } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Haze } from "@/components/design/Haze";
import { TEXT } from "@/lib/text";
import { goToStart, navigate, useSheet } from "../../_nav/navigation";
import Home from "../../_screens/home";
import Reading from "../../_screens/reading";
import { useApp } from "../app-context";
import { DemoBadge } from "../demo/DemoBadge";
import { useLanguageChange } from "../use-language-change";
import { Composer } from "./Composer";
import { fromReal, fromSample, type Shown } from "./shown";
import { useConversation, type Conversation } from "./use-conversation";

export type BodyProps = { shown: Shown; chat: Conversation; startOver: () => void };

type FrameProps = {
  shown: Shown;
  Body: ComponentType<BodyProps>;
  /** Called as a question goes, such as to move to the answers. */
  onAsk?: () => void;
};

/** Under a long list it stays at the bottom of the screen. Its band is full width. */
function Foot({ shown, chat }: { shown: Shown; chat: Conversation }) {
  return (
    <footer className="sticky bottom-0 bg-page px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
      {/* The chat column, less the footer's padding. */}
      <div className="mx-auto max-w-[calc(var(--container-chat)-1.5rem)]">
        {/* It stays in view however far the list is scrolled. */}
        {shown.demo && <DemoBadge className="mx-2 mb-2" />}
        {/* From 1100 wide the panel says it instead. */}
        <p lang={shown.language.slice(0, 2)} className="mb-3 px-2 text-safety text-ink-secondary large:hidden">
          {shown.safetyLine || TEXT.safetyLine}
        </p>
        {!shown.demo && <Composer chat={chat} />}
      </div>
    </footer>
  );
}

function Header({ shown, onNewPrescription }: { shown: Shown; onNewPrescription: () => void }) {
  const { entry, flow } = useApp();
  const sheet = useSheet("language");
  const change = useLanguageChange();

  return (
    <AppHeader
      title={shown.person ?? TEXT.appName}
      // A ready-made result is in one language only.
      language={shown.demo ? undefined : {
        value: entry.data.prescription?.language ?? flow.language,
        onChange: change,
        open: sheet.open,
        onOpen: () => sheet.show(),
        onClose: sheet.close,
      }}
      onNewPrescription={onNewPrescription}
      onMenu={() => navigate("saved")}
    />
  );
}

function Frame({ shown, Body, onAsk }: FrameProps) {
  const { flow } = useApp();
  const chat = useConversation(shown);
  const asking: Conversation = {
    ...chat,
    send: (text) => {
      chat.send(text);
      onAsk?.();
    },
  };

  function startOver() {
    flow.startOver();
    goToStart();
  }

  return (
    <>
      <Haze size="strip" />
      <Header shown={shown} onNewPrescription={startOver} />
      {/* The chat column (R8.5). A phone has no box of its own for it. */}
      <div className="contents tablet:mx-auto tablet:flex tablet:w-full tablet:max-w-chat tablet:flex-1 tablet:flex-col">
        <Body shown={shown} chat={chat} startOver={startOver} />
      </div>
      <Foot shown={shown} chat={asking} />
    </>
  );
}

/** The sample in the history entry, else the real prescription once explained. */
export function useShown(): Shown | null {
  const { entry, flow } = useApp();
  const sample = entry.data.prescription;
  if (sample) return { ...fromSample(sample), demo: entry.data.demo };

  const { scan, explanation } = flow;
  if (!scan || !explanation) return null;
  return fromReal(scan, explanation, flow.savedItems.find(({ id }) => id === scan.id)?.person);
}

/** Where to be with nothing to show: still being read, for example after a reload, or nothing at all. */
export function NothingShown() {
  const { flow } = useApp();
  return flow.scan || flow.uploading ? <Reading /> : <Home />;
}

export function PrescriptionScreen(props: Omit<FrameProps, "shown">) {
  const shown = useShown();
  return shown ? <Frame key={shown.conversation} shown={shown} {...props} /> : <NothingShown />;
}
