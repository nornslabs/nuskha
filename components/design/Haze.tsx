"use client";

import { classNames } from "@/lib/design/class-names";
import { usePageHidden } from "@/lib/design/page-hidden";
import styles from "./Haze.module.css";

export type HazeSize = "top" | "fill" | "strip" | "most";

// Painted back to front: pink wide base, coral main glow, orange hot spot, cream corner.
const SHAPES = ["pink", "coral", "orange", "cream"] as const;

/**
 * The drifting background behind a screen. Put it inside the screen element,
 * which needs `relative isolate`; the haze takes no space and no taps.
 * size: top (home), fill (the whole of its parent, on status screens), strip (chat, settings), most (voice).
 * Over the colour use text-ink only: other text colours are too faint there.
 */
export function Haze({ size = "top" }: { size?: HazeSize }) {
  const hidden = usePageHidden();

  return (
    <div aria-hidden data-haze data-paused={hidden || undefined} className={classNames(styles.haze, styles[size])}>
      {SHAPES.map((shape) => (
        <div key={shape} className={classNames(styles.shape, styles[shape])} />
      ))}
      <div className={styles.grain} />
    </div>
  );
}
