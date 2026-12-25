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
  /** Optional photo preview shown inside the message bubble (e.g. a medicine strip). */
  imageUrl?: string | null;
  imageAlt?: string;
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
export function Message({ from, text, lang, imageUrl, imageAlt, appear = false }: MessageProps) {
  const hidden = usePageHidden();
  const mine = from === "patient";
  const body = (
    <>
      <span className="sr-only">{TEXT.conversation.speaker(mine ? TEXT.conversation.you : TEXT.appName)}</span>
      <span lang={lang}>{appear ? <AppearingWords text={text} /> : text}</span>
    </>
  );

  return (
    <div
      data-paused={hidden || undefined}
      className={classNames(mine ? "flex justify-end pl-10" : "flex", appear && (mine ? styles.mine : styles.theirs))}
    >
      {imageUrl ? (
        <div
          className={classNames(
            "flex flex-col gap-2 wrap-anywhere",
            mine && "rounded-3xl bg-tint p-3",
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={imageAlt ?? text}
            className="max-h-56 w-full max-w-64 rounded-2xl border border-hairline object-cover"
          />
          <p className={mine ? "px-1" : undefined}>{body}</p>
        </div>
      ) : (
        <p className={mine ? "rounded-3xl bg-tint px-4 py-3 wrap-anywhere" : "wrap-anywhere"}>{body}</p>
      )}
    </div>
  );
}
