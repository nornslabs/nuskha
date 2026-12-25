"use client";

import { useEffect, useState } from "react";
import { AudioRow } from "@/components/design/AudioRow";
import { TEXT } from "@/lib/text";
import { useClipPlayer } from "../../_audio/use-clip-player";
import type { FamilyAudio } from "./family-audio";

const PREFIX = "family-";

/** How long one recording is, read from the file. 0 when the phone cannot tell. */
function seconds(blob: Blob): Promise<number> {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  return new Promise<number>((resolve) => {
    audio.addEventListener("loadedmetadata", () => resolve(audio.duration || 0), { once: true });
    audio.addEventListener("error", () => resolve(0), { once: true });
  }).finally(() => URL.revokeObjectURL(url));
}

function useDuration(audio: FamilyAudio | null) {
  const [known, setKnown] = useState<{ audio: FamilyAudio; total: number }>();

  useEffect(() => {
    if (!audio) return;
    let active = true;
    Promise.all(audio.clips.map(({ blob }) => seconds(blob))).then((each) => {
      const total = Math.ceil(each.reduce((sum, value) => sum + value, 0));
      if (active && Number.isFinite(total)) setKnown({ audio, total });
    });
    return () => {
      active = false;
    };
  }, [audio]);

  return known && known.audio === audio ? known.total : 0;
}

/** Listen before sending. Closing the sheet stops it. */
export function FamilyPlayer({ audio }: { audio: FamilyAudio | null }) {
  const player = useClipPlayer();
  const total = useDuration(audio);
  const playing = player.status === "playing" && player.key?.startsWith(PREFIX) === true;

  function toggle() {
    if (playing) return player.stop();
    if (!audio) return;
    player.play(audio.clips.map(({ blob }, i) => ({ key: `${PREFIX}${i}`, load: () => Promise.resolve(blob) })));
  }

  return (
    <div className="rounded-3xl border border-hairline bg-card p-3.5">
      <AudioRow
        playing={playing}
        onToggle={toggle}
        disabled={!audio}
        duration={audio ? (total ? TEXT.share.duration(total) : null) : TEXT.share.updating}
      />
    </div>
  );
}
