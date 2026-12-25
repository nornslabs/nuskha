"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { usePageHidden } from "@/lib/design/page-hidden";
import { TEXT } from "@/lib/text";
import styles from "./Conversation.module.css";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { ADD, MIC } from "./icons";

export type MessageBoxProps = {
  /** Called with the typed message, trimmed and never empty. */
  onSend: (message: string) => void;
  onAdd: () => void;
  onMic: () => void;
  /** What is already typed, such as a question kept from before. */
  initialText?: string;
  disabled?: boolean;
};

const SEND = "M12 19V5M6 11l6-6 6 6";

// Enter sends and Shift+Enter starts a new line. While an Indian-language
// keyboard is still composing a word, Enter only confirms it (keyCode 229).
function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key !== "Enter" || event.shiftKey) return;
  event.preventDefault();
  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
  event.currentTarget.form?.requestSubmit();
}

/** The mic with its ring, or Send while there is something to send. */
function MicOrSend({ typed, onMic, disabled }: { typed: boolean; onMic: () => void; disabled: boolean }) {
  const hidden = usePageHidden();
  const words = TEXT.conversation;

  return (
    <span data-paused={hidden || undefined} className="relative flex">
      <IconButton
        className="size-11!"
        type={typed ? "submit" : "button"}
        label={typed ? words.send : words.speak}
        disabled={disabled}
        onClick={typed ? undefined : onMic}
      >
        <Icon d={typed ? SEND : MIC} />
      </IconButton>
      {!typed && <span aria-hidden data-ring className={styles.ring} />}
    </span>
  );
}

/** Add, type, and speak or send. */
export function MessageBox({ onSend, onAdd, onMic, initialText = "", disabled = false }: MessageBoxProps) {
  const [text, setText] = useState(initialText);
  const message = text.trim();
  const words = TEXT.conversation;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!message || disabled) return;
    onSend(message);
    setText("");
  }

  return (
    <form onSubmit={submit} className="flex items-end gap-1 rounded-4xl border border-hairline bg-card p-1">
      <IconButton variant="text" className="size-11!" label={words.add} disabled={disabled} onClick={onAdd}>
        <Icon d={ADD} />
      </IconButton>
      {/* Grows with the text, so a long question or a large placeholder is never cut. */}
      <textarea
        rows={1}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={sendOnEnter}
        disabled={disabled}
        aria-label={words.placeholder}
        placeholder={words.placeholder}
        className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none self-center rounded-3xl px-0.5 py-2.5 text-body placeholder:text-ink-secondary"
      />
      <MicOrSend typed={message !== ""} onMic={onMic} disabled={disabled} />
    </form>
  );
}
