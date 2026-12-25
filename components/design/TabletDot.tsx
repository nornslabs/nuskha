"use client";

import { classNames } from "@/lib/design/class-names";
import type { CSSProperties } from "react";
import { formatAmount, type DoseTime, type DoseUnit } from "@/lib/design/medicine-lines";
import { usePageHidden } from "@/lib/design/page-hidden";
import { TEXT } from "@/lib/text";
import styles from "./Medicine.module.css";

export type TabletDotProps = {
  time: DoseTime;
  /** Tablets at this time. 0 draws an empty dot. */
  amount: number;
  unit?: DoseUnit;
  /** While its audio plays. */
  pulsing?: boolean;
  /** Place in the row, so dots appear one after another. */
  index?: number;
};

/** One time of day: a dot, filled or empty, with its short name below. */
export function TabletDot({ time, amount, unit = "tablet", pulsing = false, index = 0 }: TabletDotProps) {
  const hidden = usePageHidden();
  const words = TEXT.medicine;
  const filled = amount > 0;
  const label = filled
    ? words.dot(words.times[time], formatAmount(amount), words.units[unit], amount > 1)
    : words.noDose(words.times[time]);

  return (
    <span role="img" aria-label={label} className="flex min-w-9 flex-col items-center gap-1">
      <span
        className={classNames("block size-7", filled && styles.pop)}
        style={{ "--dot-index": index } as CSSProperties}
      >
        <span
          data-dot={filled ? "filled" : "empty"}
          data-paused={hidden || undefined}
          className={classNames(
            "block size-full rounded-full",
            filled ? "bg-coral" : "bg-dot-empty",
            filled && pulsing && styles.pulse,
          )}
        />
      </span>
      <span className="text-safety text-ink-secondary">{words.shortTimes[time]}</span>
      {/* An amount other than one is written out, so a half never looks like a whole. */}
      {filled && amount !== 1 && <span className="text-label font-semibold">{formatAmount(amount)}</span>}
    </span>
  );
}
