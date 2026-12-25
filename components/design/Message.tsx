"use client";

import type { CSSProperties } from "react";
import { classNames } from "@/lib/design/class-names";
import { usePageHidden } from "@/lib/design/page-hidden";
import { TEXT } from "@/lib/text";
import styles from "./Conversation.module.css";

export type MessageProps = {
  from: "patient" | "nuskha";
  text: string;
  /** Language of the text, such as "hi-IN", for its font and line height. */
  lang?: string;
  /** A new answer: its words appear one by one. */
  appear?: boolean;
};

/** The words for the eyes, and the whole sentence once for screen readers (R2.3). */
function AppearingWords({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.split(/(\s+)/).map((part, i) =>
          // Odd parts are the spaces between words.
          i % 2 ? (
            part
          ) : (
            <span key={i} data-word className={styles.word} style={{ "--word": i / 2 } as CSSProperties}>
              {part}
            </span>
          ),
        )}
      </span>
    </>
  );
}

/** One turn of the conversation: yours tinted on the right, Nuskha's plain on the left. */
export function Message({ from, text, lang, appear = false }: MessageProps) {
  const hidden = usePageHidden();
  const mine = from === "patient";

  return (
    <div
      data-paused={hidden || undefined}
      className={classNames(mine ? "flex justify-end pl-10" : "flex", appear && (mine ? styles.mine : styles.theirs))}
    >
      <p className={mine ? "rounded-3xl bg-tint px-4 py-3 wrap-anywhere" : "wrap-anywhere"}>
        <span className="sr-only">{TEXT.conversation.speaker(mine ? TEXT.conversation.you : TEXT.appName)}</span>
        <span lang={lang}>{appear ? <AppearingWords text={text} /> : text}</span>
      </p>
    </div>
  );
}
