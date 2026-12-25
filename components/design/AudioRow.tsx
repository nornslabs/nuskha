"use client";

import type { CSSProperties } from "react";
import { classNames } from "@/lib/design/class-names";
import { usePageHidden } from "@/lib/design/page-hidden";
import { TEXT } from "@/lib/text";
import styles from "./Conversation.module.css";
import { IconButton } from "./IconButton";

export type AudioRowProps = {
  /** The caller plays the audio; this row only shows it. */
  playing: boolean;
  onToggle: () => void;
  /** The line as written on the paper. */
  originalLine?: string | null;
};

// Bar heights in pixels: a drawing, not the sound itself.
const BARS = [
  4, 6, 8, 6, 10, 14, 12, 18, 16, 22, 14, 18, 10, 16, 20, 12, 22, 16, 12, 18, 10, 14, 18, 12, 16, 10, 14, 8, 12, 10, 8,
  10, 6, 8, 6, 4,
];

const PLAY = "M8 5v14l11-7Z";
const STOP = "M7 7h10v10H7Z";

function Wave({ playing }: { playing: boolean }) {
  const hidden = usePageHidden();

  return (
    <span
      aria-hidden
      data-wave
      data-paused={hidden || undefined}
      className={classNames("flex h-6 shrink-0 items-center gap-px", playing && styles.playing)}
    >
      {BARS.map((height, i) => (
        <span
          key={i}
          className={classNames("w-0.5 rounded-full bg-coral", styles.bar)}
          style={{ height, "--bar": i % 7 } as CSSProperties}
        />
      ))}
    </span>
  );
}

/** Play or stop, the wave, and the paper's own words. */
export function AudioRow({ playing, onToggle, originalLine }: AudioRowProps) {
  const words = TEXT.conversation;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <IconButton label={playing ? words.stop : words.play} onClick={onToggle}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-current">
          <path d={playing ? STOP : PLAY} />
        </svg>
      </IconButton>
      <Wave playing={playing} />
      {originalLine && (
        <p className="ml-auto min-w-0 font-paper text-paper text-ink-secondary wrap-anywhere">{originalLine}</p>
      )}
    </div>
  );
}
