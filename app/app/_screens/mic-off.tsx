"use client";

import { Icon } from "@/components/design/Icon";
import { MIC, MIC_OFF } from "@/components/design/icons";
import { StatusIcon, StatusScreen } from "@/components/design/StatusScreen";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { BackHeader } from "../_components/BackHeader";
import { typeNext } from "../_components/type-instead";
import { goBack, replaceScreen } from "../_nav/navigation";

export default function MicrophoneOff() {
  const { entry } = useApp();
  const words = TEXT.status.micOff;
  // Screens render only in the browser.
  const insecure = typeof window !== "undefined" && !window.isSecureContext;

  function typeInstead() {
    typeNext();
    // Back to the message box it was asked from. From the test menu there is none behind.
    if (entry.data.askedFrom) goBack();
    else replaceScreen("answers");
  }

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <StatusScreen
        // BackHeader brings its own space.
        header={<div className="-m-5"><BackHeader /></div>}
        // High in the haze, as in the design.
        picture={<div className="mb-[26dvh] tablet:mb-0"><StatusIcon d={MIC_OFF} /></div>}
        headline={words.headline}
        sentence={insecure ? words.insecure : words.sentence}
        primary={{
          children: (
            <>
              <Icon d={MIC} />
              {words.primary}
            </>
          ),
          onClick: () => replaceScreen("voice"),
        }}
        secondary={{ children: words.secondary, onClick: typeInstead }}
      />
    </main>
  );
}
