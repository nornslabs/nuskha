"use client";

import type { CSSProperties } from "react";
import { classNames } from "@/lib/design/class-names";
import { usePageHidden } from "@/lib/design/page-hidden";
import { TEXT } from "@/lib/text";
import styles from "./Conversation.module.css";
import { Icon } from "./Icon";
import { PLAY, STOP } from "./icons";
import { IconButton } from "./IconButton";

export type AudioRowProps = {
  /** The caller plays the audio; this row only shows it. */
  playing: boolean;
  onToggle: () => void;
  /** Optional 1-tap 0.75x slow replay callback. */
  onPlaySlowly?: () => void;
  /** The line as written on the paper. */
  originalLine?: string | null;
  /** How long the audio is, at the end of the row. */
  duration?: string | null;
  disabled?: boolean;
};

// Bar heights in pixels: a drawing, not the sound itself.
const BARS = [
  3, 6, 9, 5, 12, 18, 10, 22, 14, 26, 20, 12, 29, 17, 23, 9, 16, 27, 13, 21, 8, 18, 25, 12, 16, 7, 20, 10, 14, 5, 9,
  17, 8, 12, 5, 7,
].map((height) => Math.round(height * 0.55));

function Wave({ playing, wide }: { playing: boolean; wide: boolean }) {
  const hidden = usePageHidden();

  return (
    <span
      aria-hidden
      data-wave
      data-paused={hidden || undefined}
      className={classNames("flex h-8 shrink-0 items-center", wide ? "gap-[3px]" : "gap-px", playing && styles.playing)}
    >
      {BARS.map((height, i) => (
        <span
          key={i}
          className={classNames("w-0.5 rounded-full bg-coral", styles.bar)}
          style={{ height, "--bar": i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 0 } as CSSProperties}
        />
      ))}
    </span>
  );
}

/** Play or stop, the wave, and the paper's own words. */
export function AudioRow({ playing, onToggle, onPlaySlowly, originalLine, duration, disabled }: AudioRowProps) {
  const words = TEXT.conversation;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <IconButton label={playing ? words.stop : words.play} onClick={onToggle} disabled={disabled}>
        <Icon d={playing ? STOP : PLAY} className="size-5 fill-current" />
      </IconButton>
      <Wave playing={playing} wide={duration !== undefined} />
      {onPlaySlowly && !playing && (
        <button
          type="button"
          onClick={onPlaySlowly}
          disabled={disabled}
          className="text-label rounded-full border border-line px-2.5 py-1 text-ink hover:bg-tint disabled:opacity-50"
        >
          {TEXT.explanation.readSlowly}
        </button>
      )}
      {originalLine && (
        <p className="ml-auto min-w-0 font-paper text-paper text-ink-secondary wrap-anywhere">{originalLine}</p>
      )}
      {duration && <p className="text-label ml-auto">{duration}</p>}
    </div>
  );
}
