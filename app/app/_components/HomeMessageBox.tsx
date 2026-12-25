import { TEXT } from "@/lib/text";

/** There is nothing to ask about until a prescription has been read. */
export function HomeMessageBox() {
  return <p className="px-2 text-label text-ink-secondary">{TEXT.chat.scanFirst}</p>;
}
