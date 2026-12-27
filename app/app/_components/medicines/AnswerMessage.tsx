import { Message, type MessageProps } from "@/components/design/Message";
import type { AnswerPart } from "@/lib/records";
import { TEXT } from "@/lib/text";

/**
 * One message. An answer from the agent is shown in its parts: under each, in words,
 * where it came from and the lines of the paper it rests on. The app's own sentences
 * have no label, and a message without parts is shown as it is.
 */
export function AnswerMessage({ parts, ...message }: MessageProps & { parts: readonly AnswerPart[] }) {
  if (!parts.length) return <Message {...message} />;
  return parts.map(({ source, text, sources }, index) => (
    <div key={index} className="flex flex-col gap-1">
      <Message from="nuskha" text={text} lang={message.lang} />
      {source && <p className="text-label font-semibold text-ink-secondary">{TEXT.chat.sources[source]}</p>}
      {source === "general" && <p className="text-label text-ink-secondary">{TEXT.chat.credit}</p>}
      {sources.map(({ originalLine }, at) => (
        <p key={at} className="font-paper text-paper text-ink-secondary wrap-anywhere">{originalLine}</p>
      ))}
    </div>
  ));
}
