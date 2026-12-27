"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { PLAY, SEND_PLANE, STOP } from "@/components/design/icons";
import { Message } from "@/components/design/Message";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { useSheet } from "../../_nav/navigation";
import { useApp } from "../app-context";
import { usePrescriptionClips } from "../../_audio/prescription-clips";
import { silentClip } from "../../_audio/silent-clip";
import { useClipPlayer, type Clip } from "../../_audio/use-clip-player";
import { fetchConversation, urlConversationId, type ConversationResponse } from "../scan-api";
import { AnswerParts } from "./AnswerParts";
import { ChatTurns } from "./ChatTurns";
import { Composer } from "./Composer";
import { MedicineList } from "./MedicineList";
import { MedicineSheet } from "./MedicineSheet";
import { PageThumbnails, SkippedPageLines } from "./PageThumbnails";
import { PanelPhoto } from "./PanelPhoto";
import { PaperSnippet } from "./PaperSnippet";
import type { Shown } from "./shown";
import { isAnswerKey, type Conversation } from "./use-conversation";
import { readStripTurns, type Turn, type TurnBadge } from "../../_store/conversation";

function StatusBadge({ badge }: { badge: TurnBadge }) {
  return (
    <span
      role="status"
      className={`text-label inline-flex w-fit items-center rounded-full border px-3 py-1 font-semibold ${
        badge.tone === "warning"
          ? "border-warning bg-tint text-warning"
          : "border-line bg-card text-ink"
      }`}
    >
      {badge.text}
    </span>
  );
}

function EarlierScanTurns({ scan }: { scan: ConversationResponse["scans"][number] }) {
  const lang = scan.language.slice(0, 2);
  const { dbItems, extraLocal } = useMemo(() => {
    const saved = readStripTurns(scan.id);
    const used = new Set<number>();
    const takeLocal = (from: "patient" | "nuskha", turnId: string, text: string): Turn | undefined => {
      const idx = saved.findIndex(
        (s, i) =>
          !used.has(i) &&
          s.from === from &&
          (s.turnId ? s.turnId === turnId : s.text === text),
      );
      if (idx === -1) return undefined;
      used.add(idx);
      return saved[idx];
    };
    const matched = scan.turns.map((t) => ({
      key: t.id,
      patientLocal: takeLocal("patient", t.id, t.questionText),
      nuskhaLocal: takeLocal("nuskha", t.id, t.answerText),
      questionText: t.questionText,
      answerText: t.answerText,
      parts: t.parts ?? [],
    }));
    return { dbItems: matched, extraLocal: saved.filter((_, i) => !used.has(i)) };
  }, [scan.id, scan.turns]);

  return (
    <>
      {dbItems.map((item) => (
        <div key={item.key} className="flex flex-col gap-2">
          <Message
            from="patient"
            text={item.questionText}
            lang={lang}
            imageUrl={item.patientLocal?.imageUrl}
            imageAlt={item.patientLocal?.imageAlt}
          />
          {item.nuskhaLocal?.badge && <StatusBadge badge={item.nuskhaLocal.badge} />}
          {item.parts.length ? (
            <AnswerParts parts={item.parts} lang={lang} />
          ) : (
            <Message from="nuskha" text={item.answerText} lang={lang} />
          )}
        </div>
      ))}
      {extraLocal.map((local, idx) => (
        <div key={`local-${local.turnId ?? local.id}-${idx}`} className="flex flex-col gap-2">
          {local.badge && <StatusBadge badge={local.badge} />}
          <Message
            from={local.from}
            text={local.text}
            lang={local.language.slice(0, 2)}
            imageUrl={local.imageUrl}
            imageAlt={local.imageAlt}
          />
        </div>
      ))}
    </>
  );
}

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
  const { flow, initialConversation } = useApp();
  const [convData, setConvData] = useState<ConversationResponse | null>(() => initialConversation ?? null);
  const [speakingComparison, setSpeakingComparison] = useState(false);
  const [sheetMedicines, setSheetMedicines] = useState<readonly Medicine[] | null>(null);
  // An answer being heard, or failing, is not the prescription's audio. Nor is
  // what the open sheet plays: it says how that is getting on itself.
  const own: typeof player =
    sheet.open || isAnswerKey(player.key) ? { ...player, key: null, status: "idle" } : player;

  useEffect(() => {
    const load = testAudio(variant);
    if (load) play([{ key: "summary", load }]);
  }, [variant, play]);

  const activeConvId = shown.scan?.conversationId ?? urlConversationId();
  const scanId = shown.scan?.id ?? null;
  const scanSecret = shown.scan?.secret ?? "";
  const fetchedConvRef = useRef<string | null>(
    initialConversation?.id && initialConversation.scans[0]?.id
      ? `${initialConversation.id}:${initialConversation.scans[0].id}`
      : null,
  );

  useEffect(() => {
    if (!scanId || !activeConvId) return;
    const key = `${activeConvId}:${scanId}`;
    if (fetchedConvRef.current === key) return;
    fetchedConvRef.current = key;
    let active = true;
    void fetchConversation(activeConvId, scanSecret)
      .then((data) => {
        if (active) setConvData(data);
      })
      .catch(() => {
        if (active) setConvData(null);
      });
    return () => {
      active = false;
    };
  }, [scanId, scanSecret, activeConvId]);

  const busy = own.status === "loading" || own.status === "playing";
  const currentConv = convData && activeConvId && convData.id === activeConvId ? convData : null;
  const currentScanEntry = currentConv?.scans.find((s) => s.id === shown.scan?.id);
  const activePages = flow.pages.length > 0 ? flow.pages : (currentScanEntry?.pages ?? []);
  // Only compare and list scans that belong to this same conversation.
  const earlierScans = currentConv ? currentConv.scans.filter((s) => s.id !== shown.scan?.id) : [];
  const totalScans = currentConv ? currentConv.scans.length : 1;
  const comparison = earlierScans.length > 0 ? (currentConv?.comparison ?? null) : null;

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function speakComparison() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingComparison) {
      window.speechSynthesis.cancel();
      setSpeakingComparison(false);
      return;
    }
    if (!comparison) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(comparison.spokenLine);
    utterance.onend = () => setSpeakingComparison(false);
    utterance.onerror = () => setSpeakingComparison(false);
    setSpeakingComparison(true);
    window.speechSynthesis.speak(utterance);
  }

  return (
    <>
      <main className="flex flex-1 flex-col gap-3 px-5 pt-2 pb-6">
        <PaperSnippet medicines={shown.medicines} />
        {shown.scan && (
          <div className="large:hidden">
            <PanelPhoto id={shown.scan.id} />
          </div>
        )}
        <Heading count={shown.medicines.length} person={shown.person} />
        <p className="text-label text-ink-secondary">{TEXT.language.englishNames[shown.language]}</p>
        {shown.scan && activePages.length > 0 && (
          <PageThumbnails
            scanId={shown.scan.id}
            pages={activePages}
            medicines={shown.medicines}
            onRetake={onRetake}
          />
        )}
        <Banners shown={shown} />
        {comparison && (
          <section
            aria-label={TEXT.medicines.comparisonHeading}
            className={`rounded-2xl border p-4 ${
              comparison.hasMismatch ? "border-warning bg-card" : "border-line bg-card"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2.5">
              <p className="text-label font-semibold text-ink">
                {TEXT.medicines.comparisonHeading}
              </p>
              <Button
                variant="white"
                className="min-h-10 shrink-0 border border-line px-3.5 py-1.5 text-label"
                onClick={speakComparison}
              >
                <Icon d={speakingComparison ? STOP : PLAY} className="size-4 fill-current" />
                {speakingComparison ? TEXT.explanation.stop : TEXT.medicines.hearComparison}
              </Button>
            </div>
            <ul className="mt-3 flex flex-col gap-2 text-body">
              {comparison.items.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span
                    aria-hidden
                    className={`mt-2 size-2 shrink-0 rounded-full ${
                      item.kind === "repeat" ? "bg-ink-secondary" : "bg-warning"
                    }`}
                  />
                  <span>{item.message}</span>
                </li>
              ))}
            </ul>
            {comparison.closingLine && (
              <p className="mt-3 rounded-xl bg-tint px-3 py-2 text-label font-medium text-warning">
                {comparison.closingLine}
              </p>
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
            {totalScans > 1 && (
              <p className="text-label font-semibold text-ink-secondary">
                {TEXT.medicines.prescriptionMedicines(totalScans)}
              </p>
            )}
            <MedicineList
              medicines={shown.medicines}
              lang={lang}
              playingKey={heard}
              showPageLabels={activePages.length > 1}
              onOpen={(medicine) => {
                setSheetMedicines(null);
                sheet.show({ medicine });
              }}
            />
            <SkippedPageLines pages={activePages} onRetake={onRetake} />
          </>
        )}
        <ChatTurns chat={chat} followOnOpen />
        {earlierScans.map((older, idx) => (
          <section key={older.id} className="mt-2 flex flex-col gap-2 border-t border-hairline pt-4">
            <p className="text-label font-semibold text-ink-secondary">
              {TEXT.medicines.prescriptionMedicines(earlierScans.length - idx)}
            </p>
            <PanelPhoto id={older.id} />
            {older.pages && older.pages.length > 0 && (
              <PageThumbnails
                scanId={older.id}
                pages={older.pages}
                medicines={older.medicines}
                onRetake={onRetake}
              />
            )}
            {older.explanationSummary && <p className="text-body">{older.explanationSummary}</p>}
            <MedicineList
              medicines={older.medicines}
              lang={older.language.slice(0, 2)}
              playingKey={null}
              onOpen={(medicine) => {
                setSheetMedicines(older.medicines);
                sheet.show({ medicine });
              }}
            />
            <EarlierScanTurns scan={older} />
          </section>
        ))}
        <MedicineSheet
          medicines={sheetMedicines ?? shown.medicines}
          clip={sheetMedicines || shown.demo ? undefined : clips.medicine}
          open={sheet.open}
          onClose={() => {
            setSheetMedicines(null);
            sheet.close();
          }}
        />
      </main>
      <footer className="sticky bottom-0 z-20 border-t border-hairline bg-page px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
        <div className="mx-auto flex max-w-chat flex-col gap-2">
          {shown.medicines.length > 0 && (
            <>
              <p lang={lang} className="text-safety text-ink-secondary">
                {shown.safetyLine || TEXT.safetyLine}
              </p>
              {shown.demo ? (
                <p className="text-label text-ink-secondary">{TEXT.demo.limits}</p>
              ) : (
                <>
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
            </>
          )}
          {!shown.demo && <Composer chat={chat} />}
        </div>
      </footer>
    </>
  );
}
