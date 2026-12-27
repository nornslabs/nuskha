// Asking about the prescription on screen, and hearing the answers.
import { useEffect, useState } from "react";
import { TEXT } from "@/lib/text";
import { useApp } from "../app-context";
import { useClipPlayer, type Clip } from "../../_audio/use-clip-player";
import { useAnswerMode } from "../../_store/answer-mode";
import {
  answerHeard,
  clearError,
  hydrateTurns,
  loadSessionTurns,
  sendQuestion,
  turnsFromRecords,
  useStoredConversation,
  type Turn,
} from "../../_store/conversation";
import { PACES, useSpeed } from "../../_store/speed";
import { fetchConversation, fetchScan } from "../scan-api";
import { answerFor, sampleTurns } from "./reply";
import type { Shown } from "./shown";

const ANSWER_KEY = "answer-";

export const isAnswerKey = (key: string | null) => key?.startsWith(ANSWER_KEY) ?? false;

/** Unsupported browsers count as tapped: asking takes a tap. */
const hasTapped = () => navigator.userActivation?.hasBeenActive ?? true;

/** A new answer is spoken as it arrives in Voice mode, and can be heard again. */
function useAnswerAudio(key: string, turns: readonly Turn[], unheard: number | null) {
  const player = useClipPlayer();
  const { play } = player;
  const mode = useAnswerMode();
  const rate = PACES[useSpeed()];
  const clip = (id: number, load: Clip["load"]): Clip => ({ key: `${ANSWER_KEY}${id}`, load, rate });
  const fresh = turns.find((turn) => turn.id === unheard);

  // From an effect, so an answer arriving after the screen is left stays silent.
  useEffect(() => {
    if (!fresh?.load) return;
    answerHeard(key);
    if (mode === "voice" && hasTapped()) play([{ key: `${ANSWER_KEY}${fresh.id}`, load: fresh.load, rate }]);
  }, [key, fresh, mode, rate, play]);

  const sounding = player.status === "loading" || player.status === "playing";

  return {
    isPlaying: (id: number) => sounding && player.key === `${ANSWER_KEY}${id}`,
    toggle: (id: number, load: Clip["load"]) =>
      sounding && player.key === `${ANSWER_KEY}${id}` ? player.stop() : play([clip(id, load)]),
    playSlowly: (id: number, load: Clip["load"]) => play([{ key: `${ANSWER_KEY}${id}`, load, rate: PACES.slow }]),
    blocked: player.status === "failed" && isAnswerKey(player.key),
  };
}

/** A sample has no server: it answers with made-up replies. */
export function useConversation(shown: Shown) {
  const { scan, conversation: key, language } = shown;
  const { initialConversation } = useApp();
  const initialTurns = initialConversation?.scans.find((s) => s.id === key)?.turns;
  const seed = scan
    ? (initialTurns ? turnsFromRecords(initialTurns, language) : [])
    : sampleTurns(shown);
  const stored = useStoredConversation(key, seed);
  const [problem, setProblem] = useState<string | null>(null);
  const audio = useAnswerAudio(key, stored.turns, stored.unheard);
  const pending = stored.pending;

  const scanId = scan?.id ?? null;
  const scanSecret = scan?.secret ?? "";
  const scanConvId = scan?.conversationId ?? null;
  const hasInitialTurns = initialTurns !== undefined;

  useEffect(() => {
    if (!scanId) return;
    loadSessionTurns(key);
    if (hasInitialTurns) return;
    let active = true;
    const loadFromApi = scanConvId
      ? fetchConversation(scanConvId, scanSecret).then(
          (conv) => conv.scans.find((s) => s.id === scanId)?.turns ?? null,
        )
      : scanSecret
        ? fetchScan({ id: scanId, secret: scanSecret }).then((res) => res.turns ?? null)
        : Promise.resolve(null);
    void loadFromApi
      .then((turns) => {
        if (active && turns) hydrateTurns(key, turns, language, { force: true });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scanId, scanSecret, scanConvId, hasInitialTurns, key, language]);

  function send(text: string) {
    if (!text.trim() || pending) return;
    setProblem(null);
    clearError(key);
    void sendQuestion({ key, seed, text, language, answer: (onProgress) => answerFor(shown, text.trim(), undefined, onProgress) }).then(() => {
      if (!scan?.conversationId) return;
      void fetchConversation(scan.conversationId, scan.secret)
        .then((conv) => {
          const turns = conv.scans.find((s) => s.id === scan.id)?.turns;
          if (turns) hydrateTurns(key, turns, language, { force: true });
        })
        .catch(() => {});
    });
  }

  return {
    key,
    turns: stored.turns,
    pending,
    progress: stored.progress,
    send,
    error: problem ?? stored.error ?? (audio.blocked ? TEXT.chat.tapToHear : null),
    isPlaying: audio.isPlaying,
    toggle: audio.toggle,
    playSlowly: audio.playSlowly,
    add: () => {
      if (scan) setProblem(TEXT.chat.addUnsupported);
    },
  };
}

export type Conversation = ReturnType<typeof useConversation>;
