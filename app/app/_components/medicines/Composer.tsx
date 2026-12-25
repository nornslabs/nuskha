import { MessageBox } from "@/components/design/MessageBox";
import { TEXT } from "@/lib/text";
import { askByVoice, stoppedOffline } from "../../_nav/navigation";
import { draftOf } from "../../_store/draft";
import { useApp } from "../app-context";
import { urlConversationId } from "../scan-api";
import { useTypeHere } from "../type-instead";
import { usePhotoPickers } from "../use-photo-pickers";
import type { Conversation } from "./use-conversation";

/** The message box, and what is happening to the question. */
export function Composer({ chat }: { chat: Conversation }) {
  const { flow } = useApp();
  const box = useTypeHere();
  const pickers = usePhotoPickers({
    conversationId: flow.scan?.conversationId ?? urlConversationId() ?? null,
  });

  function send(text: string) {
    if (stoppedOffline()) return false;
    chat.send(text);
  }

  return (
    <div ref={box}>
      {pickers.inputs}
      {chat.pending && <p aria-live="polite" className="mb-2 px-2 text-label text-ink-secondary">{TEXT.chat.working}</p>}
      {chat.error && <p role="status" className="mb-2 px-2 text-label text-ink-secondary">{chat.error}</p>}
      <MessageBox
        {...draftOf(chat.key)}
        disabled={chat.pending}
        onSend={send} onAdd={pickers.upload}
        onMic={askByVoice}
      />
    </div>
  );
}
