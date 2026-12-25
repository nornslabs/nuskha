"use client";

import { useEffect } from "react";
import { Button } from "@/components/design/Button";
import { TEXT } from "@/lib/text";
import { useSheet } from "../../_nav/navigation";
import { usePrescriptionClips } from "../../_audio/prescription-clips";
import { silentClip } from "../../_audio/silent-clip";
import { useClipPlayer, type Clip } from "../../_audio/use-clip-player";
import { ChatTurns } from "./ChatTurns";
import { MedicineList } from "./MedicineList";
import { MedicineSheet } from "./MedicineSheet";
import { NextDoseCard } from "./NextDoseCard";
import { PaperSnippet } from "./PaperSnippet";
import { PharmacistPrintout } from "./PharmacistPrintout";
import { PlayActions } from "./PlayActions";
import { StripCheckButton } from "./StripCheckButton";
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
  // An answer being heard, or failing, is not the prescription's audio. Nor is
  // what the open sheet plays: it says how that is getting on itself.
  const own: typeof player =
    sheet.open || isAnswerKey(player.key) ? { ...player, key: null, status: "idle" } : player;

  useEffect(() => {
    const load = testAudio(variant);
    if (load) play([{ key: "summary", load }]);
  }, [variant, play]);

  return (
    <main className="flex flex-1 flex-col gap-3 px-5 pt-2 pb-4">
      <PaperSnippet medicines={shown.medicines} />
      <Heading count={shown.medicines.length} person={shown.person} />
      <Banners shown={shown} />
      {shown.medicines.length === 0 ? (
        <NoMedicines onRetake={onRetake} />
      ) : (
        <>
          <p lang={lang} data-playing={heard === "summary" || undefined} className="rounded-2xl data-playing:bg-tint">
            {shown.summary}
          </p>
          <NextDoseCard medicines={shown.medicines} scan={shown.scan} demo={shown.demo} />
          <MedicineList
            medicines={shown.medicines}
            lang={lang}
            playingKey={heard}
            onOpen={(medicine) => sheet.show({ medicine })}
          />
          {shown.demo ? (
            // Its sound and answers would be made up, so it offers neither.
            <p className="text-label text-ink-secondary">{TEXT.demo.limits}</p>
          ) : (
            <>
              <PlayActions
                player={own}
                scan={shown.scan}
                onPlayAll={() => play(clips.all)}
                onPlaySlowly={() => play(clips.allSlow)}
                onSend={onSend}
              />
              <StripCheckButton scan={shown.scan} />
              <PharmacistPrintout medicines={shown.medicines} person={shown.person} safetyLine={shown.safetyLine} />
            </>
          )}
        </>
      )}
      <ChatTurns chat={chat} />
      <MedicineSheet medicines={shown.medicines} clip={shown.demo ? undefined : clips.medicine} open={sheet.open} onClose={sheet.close} />
    </main>
  );
}
