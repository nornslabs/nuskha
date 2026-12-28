"use client";

import { ChoiceChips } from "@/components/design/ChoiceChips";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { CHEVRON_RIGHT, DOWNLOAD, LOCK, TRASH } from "@/components/design/icons";
import { SegmentedSwitch } from "@/components/design/SegmentedSwitch";
import { classNames } from "@/lib/design/class-names";
import { TEXT_SIZES } from "@/lib/design/text-size";
import { BackHeader } from "../_components/BackHeader";
import { MemorySettings } from "../_components/MemorySettings";
import { LANGUAGE_OPTIONS } from "../_components/language-options";
import { useDeleteEverything } from "../_components/use-delete-everything";
import { useText } from "../_components/use-text";
import { navigate } from "../_nav/navigation";
import { ANSWER_MODES, saveAnswerMode, useAnswerMode } from "../_store/answer-mode";
import { saveLanguage, useSavedLanguage } from "../_store/language";
import { useInstall } from "../_store/install";
import { SPEEDS, saveSpeed, useSpeed } from "../_store/speed";
import { saveTextSize, useSavedTextSize } from "../_store/text-size";

type RowProps = { icon: string; label: string; onClick?: () => void; danger?: boolean };

/** A line that opens something, or deletes. */
function Row({ icon, label, onClick, danger }: RowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={classNames(
        "flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-2xl text-left text-medicine",
        danger && "text-coral-text",
      )}
    >
      <Icon d={icon} />
      <span className="min-w-0 flex-1">{label}</span>
      {!danger && <Icon d={CHEVRON_RIGHT} />}
    </button>
  );
}

export default function Settings() {
  const t = useText();
  const words = t.settings;
  const answerOptions = ANSWER_MODES.map((value) => ({ value, label: words.answerModes[value] }));
  const speedOptions = SPEEDS.map((value) => ({ value, label: words.speeds[value] }));
  const sizeOptions = TEXT_SIZES.map((value) => ({ value, label: words.textSizes[value] }));
  const deleteEverything = useDeleteEverything();
  const { installed } = useInstall();
  const answerMode = useAnswerMode();
  const speed = useSpeed();
  const textSize = useSavedTextSize();
  const language = useSavedLanguage() ?? "en-IN";

  return (
    <>
      <Haze size="strip" />
      <BackHeader title={words.title} />
      <main className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] tablet:mx-auto tablet:w-full tablet:max-w-150">
        {/* A phone has the title in the header. */}
        <h1 className="sr-only tablet:not-sr-only tablet:text-screen">{words.title}</h1>
        <div data-card className="contents tablet:flex tablet:flex-col tablet:gap-4 tablet:rounded-3xl tablet:border tablet:border-hairline tablet:bg-card tablet:p-5">
          <SegmentedSwitch label={words.answers} options={answerOptions} value={answerMode} onChange={saveAnswerMode} onHaze />
          <SegmentedSwitch label={words.speed} options={speedOptions} value={speed} onChange={saveSpeed} />
          <SegmentedSwitch label={words.textSize} options={sizeOptions} value={textSize} onChange={saveTextSize} />
          <ChoiceChips label={words.language} options={LANGUAGE_OPTIONS} value={language} onChange={saveLanguage} stretch={false} />
          <MemorySettings />
          <div className="tablet:divide-y tablet:divide-hairline tablet:border-t tablet:border-hairline">
            {!installed && <Row icon={DOWNLOAD} label={words.install} onClick={() => navigate("install")} />}
            <Row icon={LOCK} label={words.privacy} onClick={() => navigate("privacy")} />
            <Row icon={TRASH} label={words.deleteEverything} onClick={deleteEverything.ask} danger />
          </div>
        </div>
      </main>
      {deleteEverything.confirm}
    </>
  );
}
