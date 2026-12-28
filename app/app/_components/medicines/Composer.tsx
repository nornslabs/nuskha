import { MessageBox } from "@/components/design/MessageBox";
import { TEXT } from "@/lib/text";
import { askByVoice, stoppedOffline } from "../../_nav/navigation";
import { draftOf } from "../../_store/draft";
import { useApp } from "../app-context";
import { urlConversationId } from "../scan-api";
import { useTypeHere } from "../type-instead";
import { usePhotoPickers } from "../use-photo-pickers";
import { useText } from "../use-text";
import type { Conversation } from "./use-conversation";

/** The message box, and what is happening to the question. */
export function Composer({ chat }: { chat: Conversation }) {
  const { flow } = useApp();
  const t = useText();
  const box = useTypeHere();
  const pickers = usePhotoPickers({
    conversationId: flow.scan?.conversationId ?? urlConversationId() ?? null,
  });
  const translating = flow.translatingTo !== null;

  function send(text: string) {
    if (translating || stoppedOffline()) return false;
    chat.send(text);
  }

  return (
    <div ref={box}>
      {pickers.inputs}
      {chat.pending && <p aria-live="polite" className="mb-2 px-2 text-label text-ink-secondary">{TEXT.chat.working}</p>}
      {chat.error && <p role="status" className="mb-2 px-2 text-label text-ink-secondary">{chat.error}</p>}
      <MessageBox
        {...draftOf(chat.key)}
        disabled={chat.pending || translating}
        onSend={send} onAdd={pickers.upload}
        onMic={askByVoice}
      />
      {flow.translatingTo && (
        <p aria-live="polite" className="mt-2 px-2 text-label text-ink-secondary">
          {t.chat.translatingTo(t.language.englishNames[flow.translatingTo])}
        </p>
      )}
      {!flow.translatingTo && flow.translateError && (
        <p role="status" className="mt-2 flex items-center gap-2 px-2 text-label text-warning">
          <span>{flow.translateError.message}</span>
          <button
            type="button"
            onClick={flow.retryTranslate}
            className="font-medium underline underline-offset-2"
          >
            {t.chat.retry}
          </button>
        </p>
      )}
    </div>
  );
}
