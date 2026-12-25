"use client";

import type { ReactNode } from "react";
import { classNames } from "@/lib/design/class-names";
import { usePageHidden } from "@/lib/design/page-hidden";
import styles from "./ReadingLine.module.css";

/**
 * A photo being read, with a coral line sweeping down it. Pass the picture as
 * `children`, with its own alt text; round or tilt it through `className`.
 */
export function ReadingPhoto({ children, className }: { children: ReactNode; className?: string }) {
  const hidden = usePageHidden();

  return (
    <div
      data-reading-photo
      data-paused={hidden || undefined}
      className={classNames("relative overflow-hidden", styles.float, className)}
    >
      {children}
      <div aria-hidden="true" data-paused={hidden || undefined} className={styles.sweep}>
        <div data-reading-line className={styles.line} />
      </div>
    </div>
  );
}
