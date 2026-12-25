"use client";

import { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { DOWNLOAD } from "@/components/design/icons";
import { StatusScreen } from "@/components/design/StatusScreen";
import { TEXT } from "@/lib/text";
import { AppIcon } from "../_components/AppIcon";
import { BackHeader } from "../_components/BackHeader";
import { useMinWidth } from "../_components/use-min-width";
import { goBack } from "../_nav/navigation";
import { promptInstall, snoozeInstall, useInstall } from "../_store/install";

const words = TEXT.install;

/** The iPhone installs from its Share menu, so it is told the way. */
function IosSteps() {
  return (
    <ol className="flex list-decimal flex-col gap-1 pl-6 text-body">
      {words.iosSteps.map((step) => <li key={step}>{step}</li>)}
    </ol>
  );
}

export default function Install() {
  const { installed, ios, canPrompt } = useInstall();
  // For a browser with neither a prompt nor the Share menu: the button says how.
  const [asked, setAsked] = useState(false);
  // The offer names the device, going by how wide it is.
  const wide = useMinWidth("tablet");
  const large = useMinWidth("large");
  const offer = wide ? words.wide(large ? words.devices.computer : words.devices.tablet) : words;
  const steps = ios && !installed;

  async function install() {
    if (!canPrompt) return setAsked(true);
    try {
      await promptInstall();
      goBack();
    } catch (error) {
      console.warn("Install prompt failed:", error);
      setAsked(true);
    }
  }

  function notNow() {
    snoozeInstall();
    goBack();
  }

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <StatusScreen
        // BackHeader brings its own space.
        header={<div className="-m-5"><BackHeader /></div>}
        // High in the haze, as in the design.
        picture={<div className="mb-[26dvh] tablet:mb-0"><AppIcon /></div>}
        headline={offer.headline}
        sentence={offer.sentence}
        notice={steps ? <IosSteps /> : asked && <p role="status" className="text-body">{words.howTo}</p>}
        primary={steps ? undefined : {
          children: (
            <>
              <Icon d={DOWNLOAD} />
              {offer.primary}
            </>
          ),
          onClick: () => void install(),
        }}
        secondary={{ children: words.secondary, onClick: notNow }}
      />
    </main>
  );
}
