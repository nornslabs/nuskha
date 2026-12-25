import { MessageBox } from "@/components/design/MessageBox";
import { TEXT } from "@/lib/text";
import { askByVoice } from "../../_nav/navigation";
import { useTypeHere } from "../type-instead";
import { usePhotoPickers } from "../use-photo-pickers";
import type { Conversation } from "./use-conversation";

/** The message box, and what is happening to the question. */
export function Composer({ chat }: { chat: Conversation }) {
  const box = useTypeHere();
  const pickers = usePhotoPickers();

  return (
    <div ref={box}>
      {pickers.inputs}
      {chat.pending && <p aria-live="polite" className="mb-2 px-2 text-label text-ink-secondary">{TEXT.chat.working}</p>}
      {chat.error && <p role="status" className="mb-2 px-2 text-label text-ink-secondary">{chat.error}</p>}
      <MessageBox disabled={chat.pending} onSend={chat.send} onAdd={pickers.upload} onMic={askByVoice} />
    </div>
  );
}
