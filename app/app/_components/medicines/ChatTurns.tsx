import { useEffect, useRef } from "react";
import { AudioRow } from "@/components/design/AudioRow";
import { Message } from "@/components/design/Message";
import { TEXT } from "@/lib/text";
import { useApp } from "../app-context";
import { useAnswerMode } from "../../_store/answer-mode";
import type { Turn } from "../../_store/conversation";
import type { AnswerKind } from "@/lib/records";
import { AnswerParts } from "./AnswerParts";
import type { Conversation } from "./use-conversation";

const PAPER = "font-paper text-paper text-ink-secondary wrap-anywhere";

/** Not a refusal, though they may rest on no line of the paper. */
const NOT_REFUSALS: readonly (AnswerKind | undefined)[] = ["consult", "no_info", "off_topic"];

/** One question, or one answer with Play and the line of the paper it rests on. */
function ChatTurn({ turn, chat }: { turn: Turn; chat: Conversation }) {
  const { load } = turn;
  const parts = turn.parts ?? [];
  // A part has its own lines under it.
  const [first, ...others] = parts.length ? [] : turn.sources.map((source) => source.originalLine);
  const isRefusal =
    !turn.badge &&
    turn.from === "nuskha" &&
    !NOT_REFUSALS.includes(turn.kind) &&
    (turn.grounded === false ||
      (turn.sources.length === 0 && turn.text.toLowerCase().includes("does not say")));

  return (
    <div className="flex flex-col gap-2">
      {turn.badge && (
        <span
          role="status"
          className={`text-label inline-flex w-fit items-center rounded-full border px-3 py-1 font-semibold ${
            turn.badge.tone === "warning"
              ? "border-warning bg-tint text-warning"
              : "border-line bg-card text-ink"
          }`}
        >
          {turn.badge.text}
        </span>
      )}
      {isRefusal && (
        <span
          role="status"
          className="text-label inline-flex w-fit items-center rounded-full border border-warning bg-tint px-3 py-1 font-semibold text-warning"
        >
          {TEXT.scan.notOnPrescription}
        </span>
      )}
      {parts.length ? (
        <AnswerParts parts={parts} lang={turn.language} />
      ) : (
        <Message
          from={turn.from}
          text={turn.text}
          lang={turn.language}
          imageUrl={turn.imageUrl}
          imageAlt={turn.imageAlt}
        />
      )}
      {load ? (
        <AudioRow
          playing={chat.isPlaying(turn.id)}
          onToggle={() => chat.toggle(turn.id, load)}
          onPlaySlowly={() => chat.playSlowly(turn.id, load)}
          originalLine={first}
        />
      ) : (
        first && <p className={PAPER}>{first}</p>
      )}
      {others.map((line, index) => (
        <p key={index} className={PAPER}>{line}</p>
      ))}
    </div>
  );
}

/** Typing or voice-response indicator while the LLM is generating an answer. */
function PendingTurn({ mode }: { mode: "voice" | "text" }) {
  const { agentEnabled } = useApp();
  const waiting = mode === "voice" ? TEXT.chat.preparingVoice : TEXT.chat.typing;
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2.5 text-label text-ink-secondary">
      {mode === "voice" ? (
        <span aria-hidden className="inline-flex h-4 items-center gap-0.5">
          <span className="h-2 w-0.5 animate-pulse rounded-full bg-ink-secondary" />
          <span className="h-4 w-0.5 animate-pulse rounded-full bg-ink-secondary [animation-delay:150ms]" />
          <span className="h-3 w-0.5 animate-pulse rounded-full bg-ink-secondary [animation-delay:300ms]" />
          <span className="h-4 w-0.5 animate-pulse rounded-full bg-ink-secondary [animation-delay:450ms]" />
        </span>
      ) : (
        <span aria-hidden className="inline-flex items-center gap-1">
          <span className="size-1.5 animate-bounce rounded-full bg-ink-secondary" />
          <span className="size-1.5 animate-bounce rounded-full bg-ink-secondary [animation-delay:150ms]" />
          <span className="size-1.5 animate-bounce rounded-full bg-ink-secondary [animation-delay:300ms]" />
        </span>
      )}
      <span>{agentEnabled ? TEXT.chat.checking : waiting}</span>
    </div>
  );
}

/** The questions and answers. `followOnOpen` starts at the newest one. */
export function ChatTurns({ chat, followOnOpen = false }: { chat: Conversation; followOnOpen?: boolean }) {
  const mode = useAnswerMode();
  const last = useRef<HTMLDivElement>(null);
  const count = chat.turns.length;
  const seen = useRef(followOnOpen ? 0 : count);

  // A new turn or pending indicator must not stay below the fold or under the footer.
  useEffect(() => {
    if (count > seen.current || chat.pending) last.current?.scrollIntoView({ block: "center" });
    seen.current = count;
  }, [count, chat.pending]);

  if (!count && !chat.pending) return null;
  return (
    <section aria-label={TEXT.chat.questions} aria-live="polite" className="flex flex-col gap-4">
      {chat.turns.map((turn, index) => (
        <div
          key={turn.id}
          ref={!chat.pending && index === count - 1 ? last : undefined}
          className="scroll-mt-36"
        >
          <ChatTurn turn={turn} chat={chat} />
        </div>
      ))}
      {chat.pending && (
        <div ref={last} className="scroll-mt-36">
          <PendingTurn mode={mode} />
        </div>
      )}
    </section>
  );
}
