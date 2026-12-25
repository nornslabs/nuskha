"use client";

// One thing that went wrong, a way forward, and Listen (R3.7, R3.16).
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { STOP } from "@/components/design/icons";
import { StatusIcon, StatusScreen } from "@/components/design/StatusScreen";
import type { ErrorKind } from "@/lib/error-speech";
import { TEXT } from "@/lib/text";
import { errorClip } from "../_audio/error-clips";
import { useClipPlayer } from "../_audio/use-clip-player";
import { useApp } from "./app-context";
import { BackHeader } from "./BackHeader";
import { ErrorAlert } from "./ErrorAlert";

const ICONS: Record<ErrorKind, string> = {
  "upload-failed": "M12 15V4M7 9l5-5 5 5M5 20h14",
  "slow-reading": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 3",
  "went-wrong": "M12 4 2.5 20h19ZM12 10v4M12 17h.01",
};
const SPEAKER = "M4 9v6h4l5 4V5L8 9ZM16 9a4 4 0 0 1 0 6";

type ErrorScreenProps = {
  kind: ErrorKind;
  onTryAgain: () => void;
  onAnotherPhoto: () => void;
  /** Why the last try did not start. */
  notice?: string | null;
};

/** Plays the recording in the chosen language. Nothing plays until it is pressed. */
function Listen({ kind }: { kind: ErrorKind }) {
  const { flow } = useApp();
  const player = useClipPlayer();
  const clip = errorClip(kind, flow.language);
  const mine = player.key === clip.key;
  const busy = mine && (player.status === "loading" || player.status === "playing");

  return (
    <>
      {mine && player.status === "failed" && <ErrorAlert message={TEXT.explanation.audioFailed} />}
      <Button variant="white" onClick={busy ? player.stop : () => player.play([clip])}>
        <Icon d={busy ? STOP : SPEAKER} />
        {busy ? TEXT.errors.stopListening : TEXT.errors.listen}
      </Button>
    </>
  );
}

export function ErrorScreen({ kind, onTryAgain, onAnotherPhoto, notice }: ErrorScreenProps) {
  const { headline, sentence } = TEXT.errors.screens[kind];

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <StatusScreen
        // BackHeader brings its own space.
        header={<div className="-m-5"><BackHeader /></div>}
        picture={<StatusIcon d={ICONS[kind]} />}
        headline={headline}
        sentence={sentence}
        notice={
          <>
            {notice && <ErrorAlert message={notice} />}
            <Listen kind={kind} />
          </>
        }
        primary={{ children: TEXT.errors.tryAgain, onClick: onTryAgain }}
        secondary={{ children: TEXT.errors.anotherPhoto, onClick: onAnotherPhoto }}
      />
    </main>
  );
}
