import { useEffect, useRef, useState } from "react";
import { AudioRow } from "@/components/design/AudioRow";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { SEND_PLANE } from "@/components/design/icons";
import { TEXT } from "@/lib/text";
import { useSheet } from "../../_nav/navigation";
import { useApp } from "../app-context";
import { useAnswerMode } from "../../_store/answer-mode";
import type { Turn } from "../../_store/conversation";
import { isRefusal } from "@/lib/answer/grounded";
import { AnswerMessage } from "./AnswerMessage";
import type { Conversation } from "./use-conversation";

const PAPER = "font-paper text-paper text-ink-secondary wrap-anywhere";

function MemorySuggestionBar({ turn }: { turn: Turn }) {
  const suggestion = turn.memorySuggestion;
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "dismissed">("idle");
  const [notice, setNotice] = useState<string | null>(null);

  if (!suggestion || status === "dismissed") return null;
  if (status === "saved") {
    return notice ? <p role="status" className="text-body text-ink-secondary">{notice}</p> : null;
  }

  async function save() {
    if (!suggestion) return;
    setStatus("saving");
    try {
      const res = await fetch("/api/memory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          person: suggestion.person,
          kind: suggestion.kind,
          fact: suggestion.fact,
          ...(suggestion.replaceId ? { replaceId: suggestion.replaceId } : {}),
          ...(turn.turnId ? { sourceTurnId: turn.turnId } : {}),
          language: turn.language,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { notice?: string; allergyMatch?: string };
        setNotice([data.notice, data.allergyMatch].filter(Boolean).join(" ") || null);
        setStatus("saved");
      } else {
        setStatus("idle");
      }
    } catch {
      setStatus("idle");
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="white"
        className="min-h-12 border border-line"
        disabled={status === "saving"}
        onClick={() => void save()}
      >
        {TEXT.chat.saveMemory}
      </Button>
      <Button
        variant="white"
        className="min-h-12 border border-line"
        disabled={status === "saving"}
        onClick={() => setStatus("dismissed")}
      >
        {TEXT.chat.notNow}
      </Button>
    </div>
  );
}

/** One question, or one answer with Play and the line of the paper it rests on. */
function ChatTurn({ turn, chat }: { turn: Turn; chat: Conversation }) {
  const shareSheet = useSheet("share");
  const toolsSheet = useSheet("tools");
  const { load } = turn;
  const parts = turn.parts ?? [];
  // A part has its own lines under it.
  const [first, ...others] = parts.length ? [] : turn.sources.map((source) => source.originalLine);
  const notOnPaper =
    !turn.badge &&
    turn.from === "nuskha" &&
    (isRefusal(turn) ||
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
      {notOnPaper && (
        <span
          role="status"
          className="text-label inline-flex w-fit items-center rounded-full border border-warning bg-tint px-3 py-1 font-semibold text-warning"
        >
          {TEXT.scan.notOnPrescription}
        </span>
      )}
      <AnswerMessage
        from={turn.from}
        text={turn.text}
        lang={turn.language}
        imageUrl={turn.imageUrl}
        imageAlt={turn.imageAlt}
        parts={parts}
      />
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
      {turn.offeredAction === "send_to_family" && (
        <Button variant="white" className="min-h-12 w-fit border border-line" onClick={() => shareSheet.show()}>
          <Icon d={SEND_PLANE} />
          {TEXT.medicines.sendToFamily}
        </Button>
      )}
      {turn.offeredAction === "set_reminder" && (
        <Button variant="white" className="min-h-12 w-fit border border-line" onClick={() => toolsSheet.show()}>
          {TEXT.chat.setReminder}
        </Button>
      )}
      <MemorySuggestionBar turn={turn} />
    </div>
  );
}

/** Typing or voice-response indicator while the LLM is generating an answer. */
function PendingTurn({ mode, progress }: { mode: "voice" | "text"; progress: Conversation["progress"] }) {
  const { agentEnabled } = useApp();
  const waiting = mode === "voice" ? TEXT.chat.preparingVoice : TEXT.chat.typing;
  const doing = progress === "looking_up" ? TEXT.chat.lookingUp : TEXT.chat.checking;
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
      <span>{agentEnabled ? doing : waiting}</span>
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
          <PendingTurn mode={mode} progress={chat.progress} />
        </div>
      )}
    </section>
  );
}
