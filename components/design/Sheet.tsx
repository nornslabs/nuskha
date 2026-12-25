"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { TEXT } from "@/lib/text";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import styles from "./Sheet.module.css";

const CROSS = "M6 6l12 12M18 6 6 18";

export type SheetProps = {
  open: boolean;
  /** Called on Escape, the back gesture and the close button. Set `open` to false. */
  onClose: () => void;
  title: string;
  children: ReactNode;
};

/**
 * Slides up from the bottom of a phone; centred on larger screens. A modal
 * <dialog>, so the browser keeps focus inside and returns it on close.
 */
export function Sheet({ open, onClose, title, children }: SheetProps) {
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
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-section min-w-0 wrap-anywhere">
              {title}
            </h2>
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
