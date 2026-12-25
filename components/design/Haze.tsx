"use client";

import { useId } from "react";
import { classNames } from "@/lib/design/class-names";
import { usePageHidden } from "@/lib/design/page-hidden";
import styles from "./Haze.module.css";
import { HAZE_SHAPES, type HazeShape, type HazeSize } from "./haze-shapes";

export type { HazeSize };

/** One blurred shape on its own layer. The layer moves; the blur never changes (R2.1). */
function Layer({ shape, filter }: { shape: HazeShape; filter: string }) {
  return (
    <div data-haze-shape className={classNames(styles.shape, styles[`drift${shape.drift}`])}>
      <svg viewBox="-100 -100 590 1044" preserveAspectRatio="none" className="block size-full">
        <filter id={filter} filterUnits="userSpaceOnUse" x="-200" y="-200" width="790" height="1244">
          <feGaussianBlur stdDeviation="34" />
        </filter>
        <g filter={`url(#${filter})`}>
          {"path" in shape ? (
            <path d={shape.path} fill={shape.fill} />
          ) : (
            <ellipse cx={shape.ellipse[0]} cy={shape.ellipse[1]} rx={shape.ellipse[2]} ry={shape.ellipse[3]} fill={shape.fill} />
          )}
        </g>
      </svg>
    </div>
  );
}

/**
 * The drifting background behind a screen. Put it inside the screen element,
 * which needs `relative isolate`; the haze takes no space and no taps.
 * Over the colour use text-ink only: other text colours are too faint there.
 */
export function Haze({ size = "top" }: { size?: HazeSize }) {
  const hidden = usePageHidden();
  const id = useId();

  return (
    <div aria-hidden data-haze data-paused={hidden || undefined} className={classNames(styles.haze, styles[size])}>
      {HAZE_SHAPES[size].map((shape, i) => (
        <Layer key={shape.fill} shape={shape} filter={`${id}-${i}`} />
      ))}
      <div className={styles.grain} />
    </div>
  );
}
