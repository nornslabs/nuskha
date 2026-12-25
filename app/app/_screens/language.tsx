"use client";

import { useState } from "react";
import { Button } from "@/components/design/Button";
import { ChoiceGroup } from "@/components/design/ChoiceGroup";
import { DottedCapsule } from "@/components/design/DottedCapsule";
import { Haze } from "@/components/design/Haze";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { goToStart } from "../_nav/navigation";
import { saveLanguage } from "../_store/language";

const words = TEXT.language;

// English name, with the language's own script under it.
const OPTIONS = (Object.keys(words.englishNames) as Language[]).map((value) => ({
  value,
  label: (
    <span className="flex min-w-0 flex-col leading-snug">
      {words.englishNames[value]}
      {value !== "en-IN" && (
        <span lang={value.slice(0, 2)} className="text-safety">
          {TEXT.app.languages[value]}
        </span>
      )}
    </span>
  ),
}));

/** Asked once, on the first visit. English is preselected. */
export default function LanguageScreen() {
  const { entry, flow } = useApp();
  const [choice, setChoice] = useState<Language>(flow.language);

  function save() {
    saveLanguage(choice);
    // On a first visit the screen underneath shows by itself.
    if (entry.screen === "language") goToStart();
  }

  return (
    <>
      <Haze />
      <header className="px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-medicine">{TEXT.appName}</header>
      <main className="flex flex-1 flex-col gap-3 px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <DottedCapsule label={TEXT.home.capsule} className="mx-auto max-w-[36dvh]" />
        <div className="flex-1" />
        <h1 className="animate-rise text-screen">{words.question}</h1>
        <p className="text-body text-ink-secondary">{words.reason}</p>
        <ChoiceGroup
          label={words.choose}
          hideLabel
          options={OPTIONS}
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
      </main>
    </>
  );
}
