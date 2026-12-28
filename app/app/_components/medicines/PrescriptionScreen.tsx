"use client";

// What the screens about one prescription share: its header, the safety line and
// the message box, and which prescription they show.
import { useState, type ComponentType } from "react";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { IconButton } from "@/components/design/IconButton";
import { CHEVRON_LEFT, PENCIL, SLIDERS } from "@/components/design/icons";
import { goToStart, useSheet } from "../../_nav/navigation";
import Home from "../../_screens/home";
import Reading from "../../_screens/reading";
import { useApp } from "../app-context";
import { RenamePrescriptionSheet } from "../saved/RenamePrescriptionSheet";
import { useLanguageChange } from "../use-language-change";
import { useText } from "../use-text";
import { CallCards } from "./CallCards";
import { CareActivityCard } from "./CareActivityCard";
import { fromReal, fromSample, type Shown } from "./shown";
import { ToolsSheet } from "./ToolsSheet";
import { useConversation, type Conversation } from "./use-conversation";

export type BodyProps = { shown: Shown; chat: Conversation; startOver: () => void };

type FrameProps = {
  shown: Shown;
  Body: ComponentType<BodyProps>;
  /** Called as a question goes, such as to move to the answers. */
  onAsk?: () => void;
};

function Header({ shown, onBack }: { shown: Shown; onBack: () => void }) {
  const { entry, flow } = useApp();
  const t = useText();
  const tools = useSheet("tools");
  const change = useLanguageChange();
  const currentLanguage = entry.data.prescription?.language ?? flow.language;
  const [renameOpen, setRenameOpen] = useState(false);
  const canRename = Boolean(shown.scan && !entry.data.prescription);

  return (
    <>
      <header className="sticky top-0 z-20 flex items-center bg-page px-2 pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-1">
        <IconButton variant="text" className="size-12!" label={t.back} onClick={onBack}>
          <Icon d={CHEVRON_LEFT} />
        </IconButton>
        {canRename ? (
          <button
            type="button"
            onClick={() => setRenameOpen(true)}
            aria-label={t.saved.renameOne(shown.person ?? t.saved.unnamed)}
            className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1 text-center text-medicine hover:bg-card"
          >
            <span className="truncate">{shown.person ?? t.appName}</span>
            <Icon d={PENCIL} className="size-4 shrink-0 text-ink-secondary" />
          </button>
        ) : (
          <span className="min-w-0 flex-1 truncate text-center text-medicine">{shown.person ?? t.appName}</span>
        )}
        <IconButton variant="text" className="size-12!" label={t.medicines.tools} onClick={() => tools.show()}>
          <Icon d={SLIDERS} />
        </IconButton>
      </header>
      <RenamePrescriptionSheet
        open={renameOpen}
        initialName={shown.person ?? ""}
        onClose={() => setRenameOpen(false)}
        onSave={(nextName) => {
          if (shown.scan) flow.renameSaved(shown.scan.id, nextName, false);
        }}
      />
      <ToolsSheet
        open={tools.open}
        onClose={tools.close}
        scan={shown.scan}
        conversationKey={shown.conversation}
        medicines={shown.medicines}
        person={shown.person}
        safetyLine={shown.safetyLine || t.safetyLine}
        language={currentLanguage}
        onLanguageChange={(next) => {
          tools.close();
          change(next);
        }}
      />
    </>
  );
}

function Frame({ shown, Body }: FrameProps) {
  const { flow } = useApp();
  const chat = useConversation(shown);

  function startOver() {
    flow.startOver();
    goToStart();
  }

  return (
    <>
      <Haze size="strip" />
      <Header shown={shown} onBack={startOver} />
      {/* The chat column (R8.5). A phone has no box of its own for it. */}
      <div className="contents tablet:mx-auto tablet:flex tablet:w-full tablet:max-w-chat tablet:flex-1 tablet:flex-col">
        {shown.scan && <CallCards scanId={shown.scan.id} />}
        {shown.scan && <CareActivityCard scanId={shown.scan.id} />}
        <Body shown={shown} chat={chat} startOver={startOver} />
      </div>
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
  return fromReal(scan, explanation, flow.personOf(scan.id));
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
