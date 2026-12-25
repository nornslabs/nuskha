import { Button } from "@/components/design/Button";
import { MessageBox } from "@/components/design/MessageBox";
import { TEXT } from "@/lib/text";
import type { Conversation } from "./use-conversation";

const BARS = 13;

function VoiceLevel({ level }: { level: number }) {
  return (
    <div role="img" aria-label={TEXT.voice.level} className="flex h-8 items-center justify-center gap-1">
      {Array.from({ length: BARS }, (_, index) => {
        const middle = (BARS - 1) / 2;
        const distance = Math.abs(index - middle) / middle;
        const height = 5 + Math.round(level * (1 - distance * 0.55) * (index % 3 + 2));
        return <span key={index} aria-hidden className="w-1 rounded-full bg-coral" style={{ height }} />;
      })}
    </div>
  );
}

function RecordingPanel({ chat }: { chat: Conversation }) {
  return (
    <div className="mb-2 rounded-xl border border-hairline bg-card p-3" aria-live="polite">
      <p className="text-label">{TEXT.voice.recording}</p>
      <VoiceLevel level={chat.level} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => chat.stopRecording(false)}>{TEXT.voice.stopAndSend}</Button>
        <Button variant="white" onClick={() => chat.stopRecording(true)}>{TEXT.voice.cancel}</Button>
      </div>
    </div>
  );
}

/** The message box, and what is happening to the question. */
export function Composer({ chat }: { chat: Conversation }) {
  return (
    <>
      {chat.recording && <RecordingPanel chat={chat} />}
      {chat.pending && <p aria-live="polite" className="mb-2 px-2 text-label text-ink-secondary">{TEXT.chat.working}</p>}
      {chat.error && <p role="status" className="mb-2 px-2 text-label text-ink-secondary">{chat.error}</p>}
      {chat.microphoneOff && (
        <div role="alertdialog" aria-label={TEXT.voice.micOffTitle} className="mb-2 rounded-xl border border-hairline bg-card p-3">
          <p>{TEXT.voice.micOff}</p>
          <Button variant="text" className="mt-2" onClick={chat.closeMicrophoneOff}>{TEXT.close}</Button>
        </div>
      )}
      <MessageBox
        key={chat.draft.version}
        initialText={chat.draft.text}
        disabled={chat.pending || chat.recording}
        onSend={(text) => void chat.send(text)}
        onAdd={chat.add}
        onMic={chat.speak}
      />
    </>
  );
}
