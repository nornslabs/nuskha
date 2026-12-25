import { useEffect, useRef } from "react";
import { AudioRow } from "@/components/design/AudioRow";
import { Message } from "@/components/design/Message";
import { TEXT } from "@/lib/text";
import type { Turn } from "../../_store/conversation";
import type { Conversation } from "./use-conversation";

const PAPER = "font-paper text-paper text-ink-secondary wrap-anywhere";

/** One question, or one answer with Play and the line of the paper it rests on. */
function ChatTurn({ turn, chat }: { turn: Turn; chat: Conversation }) {
  const { load } = turn;
  const [first, ...others] = turn.sources.map((source) => source.originalLine);
  const isRefusal =
    turn.from === "nuskha" &&
    (turn.grounded === false ||
      (turn.sources.length === 0 && turn.text.toLowerCase().includes("does not say")));

  return (
    <div className="flex flex-col gap-2">
      {isRefusal && (
        <span
          role="status"
          className="text-label inline-flex w-fit items-center rounded-full border border-warning bg-tint px-3 py-1 font-semibold text-warning"
        >
          Not on your prescription
        </span>
      )}
      <Message from={turn.from} text={turn.text} lang={turn.language} />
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

/** The questions and answers. `followOnOpen` starts at the newest one. */
export function ChatTurns({ chat, followOnOpen = false }: { chat: Conversation; followOnOpen?: boolean }) {
  const last = useRef<HTMLDivElement>(null);
  const count = chat.turns.length;
  const seen = useRef(followOnOpen ? 0 : count);

  // A new turn must not stay below the fold or under the footer.
  useEffect(() => {
    if (count > seen.current) last.current?.scrollIntoView({ block: "center" });
    seen.current = count;
  }, [count]);

  if (!count) return null;
  return (
    <section aria-label={TEXT.chat.questions} aria-live="polite" className="flex flex-col gap-4">
      {chat.turns.map((turn, index) => (
        <div key={turn.id} ref={index === count - 1 ? last : undefined} className="scroll-mt-36">
          <ChatTurn turn={turn} chat={chat} />
        </div>
      ))}
    </section>
  );
}
