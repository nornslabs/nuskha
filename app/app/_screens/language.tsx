"use client";

import { useState } from "react";
import { Button } from "@/components/design/Button";
import { ChoiceGroup } from "@/components/design/ChoiceGroup";
import { DottedCapsule } from "@/components/design/DottedCapsule";
import { Haze } from "@/components/design/Haze";
import type { Language } from "@/lib/records";
import { WIDE } from "@/components/design/wide-layout";
import { classNames } from "@/lib/design/class-names";
import { AppNameHeader } from "../_components/AppNameHeader";
import { useApp } from "../_components/app-context";
import { LANGUAGE_OPTIONS } from "../_components/language-options";
import { useText } from "../_components/use-text";
import { goToStart } from "../_nav/navigation";
import { saveLanguage } from "../_store/language";

/** Asked once, on the first visit. English is preselected. */
export default function LanguageScreen() {
  const { entry, flow } = useApp();
  const t = useText();
  const words = t.language;
  const [choice, setChoice] = useState<Language>(flow.language);

  function save() {
    saveLanguage(choice);
    // On a first visit the screen underneath shows by itself.
    if (entry.screen === "language") goToStart();
  }

  return (
    <>
      <Haze />
      {/* Up here the button is one with the chips: nothing is saved until Continue. */}
      <AppNameHeader className={WIDE.header} choice={{ value: choice, onChange: setChoice }} />
      <main
        className={classNames(
          "flex flex-1 flex-col gap-3 px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]",
          "tablet:justify-center tablet:gap-8 tablet:py-16",
          "large:flex-row-reverse large:items-center large:gap-[clamp(2.5rem,8vw,7.5rem)] large:px-10",
        )}
      >
        <DottedCapsule label={t.home.capsule} className="mx-auto max-w-[36dvh] tablet:max-w-[min(23rem,36dvh)] large:mx-0 large:w-92 large:max-w-[min(23rem,70dvh)]" />
        <div className="flex-1 tablet:hidden" />
        <div className="flex flex-col gap-3 tablet:mx-auto tablet:w-full tablet:max-w-100 large:mx-0 large:w-100 large:min-w-0">
          <h1 className={classNames("animate-rise text-screen", WIDE.headline)}>{words.question}</h1>
          <p className="text-body text-ink-secondary">{words.reason}</p>
          <ChoiceGroup
            label={words.choose}
            hideLabel
            options={LANGUAGE_OPTIONS}
            value={choice}
            onChange={setChoice}
            // Three across, fewer when large text needs the room.
            listClassName="grid grid-cols-[repeat(auto-fill,minmax(calc(6.25rem*var(--text-scale)),1fr))] gap-2"
            // The tick sits in the corner, so picking a chip never moves its words.
            optionClassName={
              "border border-hairline bg-card px-2 has-checked:bg-ink has-checked:text-card " +
              "not-has-checked:hover:bg-dot-empty motion-safe:has-enabled:active:scale-97 " +
              "[&>span:first-of-type]:absolute [&>span:first-of-type]:top-1 [&>span:first-of-type]:right-1.5"
            }
          />
          <Button className="mt-1" onClick={save}>
            {words.continue}
          </Button>
        </div>
      </main>
    </>
  );
}
