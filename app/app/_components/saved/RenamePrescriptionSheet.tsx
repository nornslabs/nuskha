"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/design/Button";
import { Sheet } from "@/components/design/Sheet";
import { useText } from "../use-text";

type RenamePrescriptionSheetProps = {
  open: boolean;
  initialName: string;
  onClose: () => void;
  onSave: (name: string) => void;
};

function RenameForm({
  initialName,
  onClose,
  onSave,
}: Omit<RenamePrescriptionSheetProps, "open">) {
  const words = useText().saved;
  const inputId = useId();
  const [value, setValue] = useState(initialName);
  const trimmed = value.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!trimmed) return;
    onSave(trimmed);
    onClose();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-label text-ink-secondary">
          {words.renameLabel}
        </label>
        <input
          id={inputId}
          type="text"
          value={value}
          maxLength={40}
          placeholder={words.renamePlaceholder}
          autoFocus
          onChange={(event) => setValue(event.target.value)}
          className="min-h-12 w-full rounded-2xl border border-line bg-page px-4 text-body text-ink outline-none focus:border-ink"
        />
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="white" className="min-h-12 flex-1" onClick={onClose}>
          {words.renameCancel}
        </Button>
        <Button type="submit" className="min-h-12 flex-1" disabled={!trimmed}>
          {words.renameSave}
        </Button>
      </div>
    </form>
  );
}

/** Modal sheet for renaming a prescription (saved list on mobile/web or active header). */
export function RenamePrescriptionSheet({
  open,
  initialName,
  onClose,
  onSave,
}: RenamePrescriptionSheetProps) {
  const words = useText().saved;

  return (
    <Sheet open={open} onClose={onClose} title={words.renameTitle}>
      {open && <RenameForm key={initialName} initialName={initialName} onClose={onClose} onSave={onSave} />}
    </Sheet>
  );
}
