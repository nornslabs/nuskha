"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { CROSS } from "./icons";
import styles from "./Sheet.module.css";


export type SheetProps = {
  open: boolean;
  /** Called on Escape, the back gesture and the close button. Set `open` to false. */
  onClose: () => void;
  title: ReactNode;
  /** A line under the title, which is then drawn large. */
  subtitle?: ReactNode;
  children: ReactNode;
};

/**
 * Slides up from the bottom of a phone; centred on larger screens. A modal
 * <dialog>, so the browser keeps focus inside and returns it on close.
 */
export function Sheet({ open, onClose, title, subtitle, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open === open) return;
    if (open) dialog.showModal();
    else dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // The close event arrives late, sometimes after the sheet has been reopened.
      onClose={() => !ref.current?.open && onClose()}
      className={styles.sheet}
    >
      {open && (
        <div className="flex flex-col gap-4 p-5 tablet:p-6">
          <div className={classNames("flex justify-between gap-3", subtitle ? "items-start" : "items-center")}>
            <div className="min-w-0 wrap-anywhere">
              <h2 id={titleId} className={subtitle ? "text-screen" : "text-section"}>
                {title}
              </h2>
              {subtitle && <p className="text-body text-ink-secondary">{subtitle}</p>}
            </div>
            <IconButton variant="text" label={TEXT.close} onClick={onClose}>
              <Icon d={CROSS} />
            </IconButton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
