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

function Frame({ shown, Body, onAsk }: FrameProps) {
  const { entry, flow } = useApp();
  const sheet = useSheet("language");
  const sample = entry.data.prescription;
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
      <AppHeader
        title={shown.person ?? TEXT.appName}
        language={{
          value: sample?.language ?? flow.language,
          onChange: (next) => {
            // A real one gives way to Reading while explained again, so its sheet goes first.
            if (!sample) sheet.close();
            flow.setLanguage(next);
          },
          open: sheet.open,
          onOpen: () => sheet.show(),
          onClose: sheet.close,
        }}
        onNewPrescription={startOver}
        onMenu={() => navigate("saved")}
      />
      {/* The chat column, at most 680 wide (R8.5). A phone has no box of its own for it. */}
      <div className="contents tablet:mx-auto tablet:flex tablet:w-full tablet:max-w-[680px] tablet:flex-1 tablet:flex-col">
        <Body shown={shown} chat={chat} startOver={startOver} />
      </div>
      {/* Under a long list it stays at the bottom of the screen. Its band is full width. */}
      <footer className="sticky bottom-0 bg-page px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
        {/* The column's 680, less the footer's padding. */}
        <div className="mx-auto max-w-[656px]">
          {/* From 1100 wide the panel says it instead. */}
          <p lang={shown.language.slice(0, 2)} className="mb-3 px-2 text-safety text-ink-secondary large:hidden">
            {shown.safetyLine || TEXT.safetyLine}
          </p>
          <Composer chat={asking} />
        </div>
      </footer>
    </>
  );
}

/** The sample in the history entry, else the real prescription once explained. */
export function useShown(): Shown | null {
  const { entry, flow } = useApp();
  const sample = entry.data.prescription;
  if (sample) return fromSample(sample);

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
