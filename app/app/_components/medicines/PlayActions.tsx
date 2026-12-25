import { useEffect, useRef } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { TEXT } from "@/lib/text";
import type { useClipPlayer } from "../../_audio/use-clip-player";

const PLAY = "M8 5v14l11-7Z";
const STOP = "M7 7h10v10H7Z";
const SEND = "M21 3 10 14M21 3l-7 18-4-7-7-4Z";

type PlayActionsProps = {
  player: ReturnType<typeof useClipPlayer>;
  onPlayAll: () => void;
  onSend: () => void;
};

/** Play all and Send to family, and how the audio is getting on (R3.6). */
export function PlayActions({ player, onPlayAll, onSend }: PlayActionsProps) {
  const words = TEXT.explanation;
  const busy = player.status === "loading" || player.status === "playing";
  const area = useRef<HTMLDivElement>(null);
  const waiting = player.status === "loading" || player.status === "failed";

  // What it says must not stay below the fold or under the footer.
  useEffect(() => {
    if (waiting) area.current?.scrollIntoView({ block: "center" });
  }, [waiting, player.status]);

  return (
    <div ref={area} className="flex flex-col gap-2">
      {/* They wrap when large text leaves no room for both on one line. */}
      <div className="flex flex-wrap gap-2">
        <Button className="flex-1" onClick={busy ? player.stop : onPlayAll}>
          <Icon d={busy ? STOP : PLAY} className="size-5 fill-current" />
          {busy ? words.stop : words.playAll}
        </Button>
        <Button variant="white" className="flex-1" onClick={onSend}>
          <Icon d={SEND} />
          {TEXT.medicines.sendToFamily}
        </Button>
      </div>
      <p role="status" className="text-label">
        {player.status === "loading" && words.loadingAudio}
        {player.status === "failed" && words.audioFailed}
      </p>
      {player.status === "failed" && (
        <Button variant="white" onClick={player.retry}>{words.retryAudio}</Button>
      )}
    </div>
  );
}
