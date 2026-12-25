import { useEffect, useRef } from "react";
import { Button } from "@/components/design/Button";
import { Message } from "@/components/design/Message";
import { TEXT } from "@/lib/text";
import type { Conversation, Turn } from "./use-conversation";

/** One question, or one answer with the lines of the paper it rests on. */
function ChatTurn({ turn, onHear }: { turn: Turn; onHear: Conversation["hear"] }) {
  const { audio } = turn;
  return (
    <div className="flex flex-col gap-1.5">
      <Message from={turn.from} text={turn.text} lang={turn.language} />
      {turn.sources?.map((source, index) => (
        <div key={index} className="ml-2 rounded-xl border border-hairline bg-card p-3 text-label">
          <p className="font-semibold">{source.medicine}</p>
          <p className="mt-1">{source.originalLine}</p>
        </div>
      ))}
      {audio && (
        <Button variant="text" className="self-start" onClick={() => onHear(turn.id, audio)}>
          {TEXT.chat.playAnswer}
        </Button>
      )}
    </div>
  );
}

/** The questions and answers under the medicines. */
export function ChatTurns({ chat }: { chat: Conversation }) {
  const last = useRef<HTMLDivElement>(null);
  const count = chat.turns.length;

  // A new turn must not stay below the fold or under the footer.
  useEffect(() => {
    if (count) last.current?.scrollIntoView({ block: "center" });
  }, [count]);

  if (!count) return null;
  return (
    <section aria-label={TEXT.chat.questions} aria-live="polite" className="flex flex-col gap-3">
      {chat.turns.map((turn, index) => (
        <div key={turn.id} ref={index === count - 1 ? last : undefined}>
          <ChatTurn turn={turn} onHear={chat.hear} />
        </div>
      ))}
    </section>
  );
}
