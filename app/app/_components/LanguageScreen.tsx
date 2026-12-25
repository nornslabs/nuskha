"use client";

import { useState } from "react";
import { Button } from "@/components/design/Button";
import { classNames } from "@/lib/design/class-names";
import { LANGUAGE_OPTIONS } from "@/lib/language-store";
import type { Language } from "@/lib/records";

export function LanguageScreen({
  initialLanguage = "en-IN",
  onConfirm,
}: {
  initialLanguage?: Language;
  onConfirm: (language: Language) => void;
}) {
  const [selected, setSelected] = useState<Language>(initialLanguage);

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-4">
      <div>
        <h1 className="text-section">Choose your language</h1>
        <p className="mt-1 text-label text-ink-secondary">
          Explanations and answers will be shown and spoken in this language.
        </p>
      </div>
      <div role="radiogroup" aria-label="Language" className="grid grid-cols-2 gap-2">
        {LANGUAGE_OPTIONS.map((option) => {
          const active = selected === option.code;
          return (
            <button
              key={option.code}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSelected(option.code)}
              className={classNames(
                "flex flex-col items-start rounded-2xl border p-3 text-left transition-colors",
                active ? "border-coral bg-tint" : "border-hairline bg-card",
              )}
            >
              <span className="font-semibold text-body">{option.english}</span>
              <span className="text-label text-ink-secondary">{option.native}</span>
            </button>
          );
        })}
      </div>
      <Button className="mt-auto w-full" onClick={() => onConfirm(selected)}>
        Continue
      </Button>
    </main>
  );
}
