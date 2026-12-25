"use client";

// The offer to install, as a card on Home. It waits there to be chosen, so no tap
// meant for something else is taken over.
import { useId } from "react";
import { Button } from "@/components/design/Button";
import { TEXT } from "@/lib/text";
import { navigate } from "../_nav/navigation";
import { snoozeInstall } from "../_store/install";
import { useApp } from "./app-context";
import { answerInstallOffer, useInstallOffer } from "./use-install-offer";
import { useInstallWords } from "./use-install-words";

export function InstallOffer() {
  const { entry, flow } = useApp();
  const finished = flow.explanation !== null || flow.savedItems.length > 0;
  // A screen from the test menu stays as the design has it.
  const shown = useInstallOffer(finished && !entry.data.test);
  const words = useInstallWords();
  const headline = useId();

  if (!shown) return null;

  function open() {
    answerInstallOffer();
    navigate("install");
  }

  function notNow() {
    snoozeInstall();
    answerInstallOffer();
  }

  return (
    <section aria-labelledby={headline} className="mb-3 rounded-2xl border border-hairline bg-card px-4 pt-3 pb-1">
      <h2 id={headline} className="text-medicine">{words.headline}</h2>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={notNow}>{TEXT.install.secondary}</Button>
        <Button variant="text" onClick={open}>{TEXT.install.open}</Button>
      </div>
    </section>
  );
}
