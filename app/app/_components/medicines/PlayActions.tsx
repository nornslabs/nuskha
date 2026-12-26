import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { PLAY, SLIDERS, STOP } from "@/components/design/icons";
import { Sheet } from "@/components/design/Sheet";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import type { useClipPlayer } from "../../_audio/use-clip-player";
import type { Scan } from "../scan-api";
import { PharmacistPrintout } from "./PharmacistPrintout";
import { ReminderControl } from "./ReminderControl";
import { StripCheckButton } from "./StripCheckButton";

const SEND = "M21 3 10 14M21 3l-7 18-4-7-7-4Z";

type PlayActionsProps = {
  player: ReturnType<typeof useClipPlayer>;
  scan?: Scan | null;
  medicines?: readonly Medicine[];
  person?: string | null;
  safetyLine: string;
  onPlayAll: () => void;
  onSend: () => void;
};

/** Play all, Send to family, and a Tools sheet for secondary actions (R3.6). */
export function PlayActions({ player, scan, medicines = [], person, safetyLine, onPlayAll, onSend }: PlayActionsProps) {
  const words = TEXT.explanation;
  const busy = player.status === "loading" || player.status === "playing";
  const area = useRef<HTMLDivElement>(null);
  const waiting = player.status === "loading" || player.status === "failed";
  const [toolsOpen, setToolsOpen] = useState(false);

  // What it says must not stay below the fold or under the footer.
  useEffect(() => {
    if (waiting) area.current?.scrollIntoView({ block: "center" });
  }, [waiting, player.status]);

  return (
    <div ref={area} className="sticky top-0 z-10 -mx-5 flex flex-col gap-2 bg-page px-5 py-2">
      {/* They wrap when large text leaves no room for both on one line. */}
      <div className="flex flex-wrap gap-2">
        <Button className="flex-1 whitespace-nowrap" onClick={busy ? player.stop : onPlayAll}>
          <Icon d={busy ? STOP : PLAY} className="size-5 fill-current" />
          {busy ? words.stop : words.playAll}
        </Button>
        <Button variant="white" className="flex-1 whitespace-nowrap" onClick={onSend}>
          <Icon d={SEND} />
          {TEXT.medicines.sendToFamily}
        </Button>
      </div>
      <Button variant="white" className="w-full" onClick={() => setToolsOpen(true)}>
        <Icon d={SLIDERS} />
        {TEXT.medicines.tools}
      </Button>
      <Sheet open={toolsOpen} onClose={() => setToolsOpen(false)} title={TEXT.medicines.tools}>
        <div className="flex flex-col gap-3">
          <ReminderControl scan={scan ?? null} />
          <StripCheckButton scan={scan ?? null} />
          <PharmacistPrintout medicines={medicines} person={person} safetyLine={safetyLine} />
        </div>
      </Sheet>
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
