import { Message } from "@/components/design/Message";
import type { AnswerPart } from "@/lib/records";
import { TEXT } from "@/lib/text";

/**
 * An answer from the agent: under each part, in words, where it came from and the
 * lines of the paper it rests on. The app's own sentences have no label.
 */
export function AnswerParts({ parts, lang }: { parts: readonly AnswerPart[]; lang: string }) {
  return parts.map(({ source, text, sources }, index) => (
    <div key={index} className="flex flex-col gap-1">
      <Message from="nuskha" text={text} lang={lang} />
      {source && <p className="text-label font-semibold text-ink-secondary">{TEXT.chat.sources[source]}</p>}
      {sources.map(({ originalLine }, at) => (
        <p key={at} className="font-paper text-paper text-ink-secondary wrap-anywhere">{originalLine}</p>
      ))}
    </div>
  ));
}
