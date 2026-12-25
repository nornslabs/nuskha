"use client";

// An outdated copy, in the language changed away from, with no way to explain it again now.
import { OFFLINE } from "@/components/design/icons";
import { StatusIcon, StatusScreen } from "@/components/design/StatusScreen";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { replaceScreen } from "../_nav/navigation";
import { BackHeader } from "./BackHeader";

const words = TEXT.saved.otherLanguage;

export function SavedElsewhere({ language, onTryAgain }: { language: Language; onTryAgain: () => void }) {
  const name = TEXT.app.languages[language];

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <StatusScreen
        // BackHeader brings its own space.
        header={<div className="-m-5"><BackHeader /></div>}
        picture={<StatusIcon d={OFFLINE} />}
        headline={words.headline(name)}
        sentence={words.sentence(name)}
        primary={{ children: TEXT.errors.tryAgain, onClick: onTryAgain }}
        secondary={{ children: words.list, onClick: () => replaceScreen("saved") }}
      />
    </main>
  );
}
