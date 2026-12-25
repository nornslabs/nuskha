"use client";

import { useState } from "react";
import { OFFLINE } from "@/components/design/icons";
import { StatusIcon, StatusScreen } from "@/components/design/StatusScreen";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { BackHeader } from "../_components/BackHeader";
import { goBack, replaceScreen } from "../_nav/navigation";

const words = TEXT.status.offline;

export default function Offline() {
  const { flow } = useApp();
  const [stillOffline, setStillOffline] = useState(false);

  function tryAgain() {
    if (!navigator.onLine) return setStillOffline(true);
    // Whatever the lost connection stopped picks up where it was.
    if (flow.error || flow.savedIn) flow.resume();
    goBack();
  }

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <StatusScreen
        // BackHeader brings its own space.
        header={<div className="-m-5"><BackHeader /></div>}
        // High in the haze, as in the design.
        picture={<div className="mb-[26dvh] tablet:mb-0"><StatusIcon d={OFFLINE} /></div>}
        headline={words.headline}
        sentence={words.sentence}
        notice={stillOffline && <p role="status" className="text-body">{words.stillOffline}</p>}
        primary={{ children: words.primary, onClick: () => replaceScreen("saved") }}
        secondary={{ children: words.secondary, onClick: tryAgain }}
      />
    </main>
  );
}
