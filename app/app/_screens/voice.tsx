"use client";

import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { IconButton } from "@/components/design/IconButton";
import { ARROW_UP, CROSS, MIC } from "@/components/design/icons";
import { VoiceWave } from "@/components/design/VoiceWave";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { BackHeader } from "../_components/BackHeader";
import { NothingShown, useShown } from "../_components/medicines/PrescriptionScreen";
import type { Shown } from "../_components/medicines/shown";
import { useSeconds } from "../_components/voice/use-seconds";
import { useVoiceQuestion } from "../_components/voice/use-voice-question";
import { SAMPLE_QUESTION } from "../_sample/answer";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

type Question = ReturnType<typeof useVoiceQuestion>;

/** Cancel, how long it has been, and Send, or the mic to record again. */
function Controls({ question }: { question: Question }) {
  const seconds = useSeconds(question.recording);
  const again = question.problem !== null && !question.recording;

  return (
    <div className="flex items-center justify-between gap-3 tablet:mx-auto tablet:w-full tablet:max-w-85">
      <IconButton variant="white" className="size-15!" label={TEXT.voice.cancel} onClick={question.cancel}>
        <Icon d={CROSS} />
      </IconButton>
      <span role="timer" className="text-screen font-normal tabular-nums">{clock(seconds)}</span>
      <IconButton
        className="size-15!"
        label={again ? TEXT.conversation.speak : TEXT.conversation.send}
        disabled={!again && !question.recording}
        onClick={again ? question.record : question.send}
      >
        <Icon d={again ? MIC : ARROW_UP} />
      </IconButton>
    </div>
  );
}

function Listening({ shown }: { shown: Shown }) {
  const { entry } = useApp();
  const question = useVoiceQuestion(shown, entry.data.askedFrom);
  // Words are only known after sending, except for a sample's.
  const words = question.sending ? TEXT.chat.working : (question.problem ?? (shown.scan ? null : SAMPLE_QUESTION));

  return (
    <div className="relative isolate flex min-h-dvh flex-1 flex-col">
      <Haze size="most" />
      <div className="flex flex-1 flex-col">
        <BackHeader />
        <main className="flex flex-1 flex-col px-5">
          <h1 className="text-home tablet:text-center tablet:text-[calc(52px*var(--text-scale))]">
            <span className="block tablet:inline">{TEXT.voice.listening}</span>{" "}
            <span className="block text-ink/70 tablet:inline">
              <span className="hidden tablet:inline">{TEXT.voice.in} </span>
              {TEXT.language.englishNames[shown.language]}
            </span>
          </h1>
          <div className="flex flex-1 items-center justify-center py-4">
            <VoiceWave label={TEXT.voice.level} level={question.level} className="max-w-[min(100%,48dvh)] tablet:max-w-[min(28rem,48dvh)] large:max-w-[min(25rem,48dvh)]" />
          </div>
        </main>
      </div>
      <footer className="flex flex-col gap-5 px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <p role="status" lang={shown.scan ? undefined : "en"} className="min-h-7 text-medicine font-normal tablet:text-center tablet:text-section tablet:font-normal">
          {words}
        </p>
        <Controls question={question} />
      </footer>
    </div>
  );
}

export default function Voice() {
  const shown = useShown();
  return shown ? <Listening key={shown.conversation} shown={shown} /> : <NothingShown />;
}
