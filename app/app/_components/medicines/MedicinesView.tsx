"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { PLAY, SEND_PLANE, STOP } from "@/components/design/icons";
import { Message } from "@/components/design/Message";
import { TEXT } from "@/lib/text";
import { useSheet } from "../../_nav/navigation";
import { usePrescriptionClips } from "../../_audio/prescription-clips";
import { silentClip } from "../../_audio/silent-clip";
import { useClipPlayer, type Clip } from "../../_audio/use-clip-player";
import { fetchConversation, savedConversationId, type ConversationResponse } from "../scan-api";
import { ChatTurns } from "./ChatTurns";
import { Composer } from "./Composer";
import { MedicineList } from "./MedicineList";
import { MedicineSheet } from "./MedicineSheet";
import { NextDoseCard } from "./NextDoseCard";
import { PaperSnippet } from "./PaperSnippet";
import type { Shown } from "./shown";
import { isAnswerKey, type Conversation } from "./use-conversation";

const BANNER = "rounded-2xl border border-warning bg-card p-3 text-warning";

/** The count, and who the prescription is for. */
function Heading({ count, person }: { count: number; person: string | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <h1 className="text-section">{count ? TEXT.medicines.count(count) : TEXT.scan.noMedicines}</h1>
      {person && <p className="text-label">{TEXT.medicines.forPerson(person)}</p>}
    </div>
  );
}

function Banners({ shown }: { shown: Shown }) {
  return (
    <>
      {shown.notSurePrescription && <p role="status" className={BANNER}>{TEXT.scan.notSureBanner}</p>}
      {shown.partial && <p role="status" className={BANNER}>{TEXT.scan.partialRead}</p>}
    </>
  );
}

/** Nothing was read, so there is nothing to play or send (R3.5). */
function NoMedicines({ onRetake }: { onRetake: () => void }) {
  return (
    <>
      <p>{TEXT.medicines.noneHint}</p>
      <Button onClick={onRetake}>{TEXT.app.anotherPhoto}</Button>
    </>
  );
}

type MedicinesViewProps = {
  shown: Shown;
  chat: Conversation;
  /** A test-menu state: "audio-loading" or "audio-failed". */
  variant?: string;
  onRetake: () => void;
  onSend: () => void;
};

/** Audio that does not arrive, or fails once, for the test menu. */
function testAudio(variant: string | undefined): Clip["load"] | null {
  if (variant === "audio-loading") return () => new Promise(() => {});
  if (variant !== "audio-failed") return null;
  let failed = false;
  return () => {
    if (failed) return silentClip();
    failed = true;
    return Promise.reject(new Error("speech_unavailable"));
  };
}

export function MedicinesView({ shown, chat, variant, onRetake, onSend }: MedicinesViewProps) {
  const player = useClipPlayer();
  const { play } = player;
  const lang = shown.language.slice(0, 2);
  const sheet = useSheet("medicine");
  const clips = usePrescriptionClips(shown.scan, shown);
  const heard = player.status === "playing" ? player.key : null;
  const [convData, setConvData] = useState<ConversationResponse | null>(null);
  // An answer being heard, or failing, is not the prescription's audio. Nor is
  // what the open sheet plays: it says how that is getting on itself.
  const own: typeof player =
    sheet.open || isAnswerKey(player.key) ? { ...player, key: null, status: "idle" } : player;

  useEffect(() => {
    const load = testAudio(variant);
    if (load) play([{ key: "summary", load }]);
  }, [variant, play]);

  useEffect(() => {
    const scan = shown.scan;
    const convId = scan?.conversationId ?? savedConversationId();
    if (!scan || !convId) return;
    let active = true;
    void fetchConversation(convId, scan.secret)
      .then((data) => {
        if (active) setConvData(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shown.scan]);

  const busy = own.status === "loading" || own.status === "playing";
  const comparison = convData?.comparison ?? null;
  const earlierScans = convData ? convData.scans.filter((s) => s.id !== shown.scan?.id) : [];

  function speakComparison() {
    if (!comparison || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(comparison.spokenLine));
  }

  return (
    <>
      <main className="flex flex-1 flex-col gap-3 px-5 pt-2 pb-6">
        <PaperSnippet medicines={shown.medicines} />
        <Heading count={shown.medicines.length} person={shown.person} />
        <p className="text-label text-ink-secondary">{TEXT.language.englishNames[shown.language]}</p>
        <Banners shown={shown} />
        {comparison && (
          <section
            aria-label={TEXT.medicines.comparisonHeading}
            className={`rounded-2xl border p-3.5 ${comparison.hasMismatch ? "border-warning bg-card" : "border-line bg-card"}`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-label font-semibold">{TEXT.medicines.comparisonHeading}</p>
              <Button variant="text" className="min-h-12 px-2" onClick={speakComparison}>
                {TEXT.medicines.hearComparison}
              </Button>
            </div>
            <ul className="mt-1.5 flex flex-col gap-1 text-body">
              {comparison.items.map((item, idx) => (
                <li key={idx}>{item.message}</li>
              ))}
            </ul>
            {comparison.closingLine && (
              <p className="mt-2 text-label font-medium text-warning">{comparison.closingLine}</p>
            )}
          </section>
        )}
        {shown.medicines.length === 0 ? (
          <NoMedicines onRetake={onRetake} />
        ) : (
          <>
            <p lang={lang} data-playing={heard === "summary" || undefined} className="rounded-2xl data-playing:bg-tint">
              {shown.summary}
            </p>
            <NextDoseCard medicines={shown.medicines} />
            <MedicineList
              medicines={shown.medicines}
              lang={lang}
              playingKey={heard}
              onOpen={(medicine) => sheet.show({ medicine })}
            />
          </>
        )}
        <ChatTurns chat={chat} />
        {earlierScans.map((older) => (
          <section key={older.id} className="mt-2 flex flex-col gap-2 border-t border-hairline pt-4">
            <p className="text-label font-semibold text-ink-secondary">
              {TEXT.medicines.earlierPrescription}
            </p>
            {older.explanationSummary && <p className="text-body">{older.explanationSummary}</p>}
            <MedicineList
              medicines={older.medicines}
              lang={older.language.slice(0, 2)}
              playingKey={null}
              onOpen={() => {}}
            />
            {older.turns.map((t) => (
              <div key={t.id} className="flex flex-col gap-2">
                <Message from="patient" text={t.questionText} lang={older.language.slice(0, 2)} />
                <Message from="nuskha" text={t.answerText} lang={older.language.slice(0, 2)} />
              </div>
            ))}
          </section>
        ))}
        <MedicineSheet medicines={shown.medicines} clip={clips.medicine} open={sheet.open} onClose={sheet.close} />
      </main>
      <footer className="sticky bottom-0 z-20 border-t border-hairline bg-page px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
        <div className="mx-auto flex max-w-chat flex-col gap-2">
          {shown.medicines.length > 0 && (
            <>
              <p lang={lang} className="text-safety text-ink-secondary">
                {shown.safetyLine || TEXT.safetyLine}
              </p>
              {own.status === "loading" && (
                <p role="status" className="text-label text-ink-secondary">{TEXT.explanation.loadingAudio}</p>
              )}
              {own.status === "failed" && (
                <p role="status" className="text-label text-warning">{TEXT.explanation.audioFailed}</p>
              )}
              <div className="flex gap-2">
                <Button className="min-h-12 flex-1" onClick={busy ? own.stop : () => play(clips.all)}>
                  <Icon d={busy ? STOP : PLAY} className="size-5 fill-current" />
                  {busy ? TEXT.explanation.stop : TEXT.explanation.playAll}
                </Button>
                <Button variant="white" className="min-h-12 flex-1 border border-line" onClick={onSend}>
                  <Icon d={SEND_PLANE} />
                  {TEXT.medicines.sendToFamily}
                </Button>
              </div>
            </>
          )}
          <Composer chat={chat} />
        </div>
      </footer>
    </>
  );
}
