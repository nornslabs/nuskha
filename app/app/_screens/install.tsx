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

const words = TEXT.install;

export default function Install() {
  // Installing from the button is phase 8. Until then it says how.
  const [asked, setAsked] = useState(false);
  // The offer names the device, going by how wide it is.
  const wide = useMinWidth("tablet");
  const large = useMinWidth("large");
  const offer = wide ? words.wide(large ? words.devices.computer : words.devices.tablet) : words;

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <StatusScreen
        // BackHeader brings its own space.
        header={<div className="-m-5"><BackHeader /></div>}
        // High in the haze, as in the design.
        picture={<div className="mb-[26dvh] tablet:mb-0"><AppIcon /></div>}
        headline={offer.headline}
        sentence={offer.sentence}
        notice={asked && <p role="status" className="text-body">{words.howTo}</p>}
        primary={{
          children: (
            <>
              <Icon d={DOWNLOAD} />
              {offer.primary}
            </>
          ),
          onClick: () => setAsked(true),
        }}
        secondary={{ children: words.secondary, onClick: goBack }}
      />
    </main>
  );
}
