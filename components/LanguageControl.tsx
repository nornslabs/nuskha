"use client";

import { useState } from "react";
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { Button } from "./design/Button";
import { ChoiceChips } from "./design/ChoiceChips";
import { Icon } from "./design/Icon";
import { Sheet } from "./design/Sheet";

const CHEVRON = "M6 9l6 6 6-6";
const OPTIONS = Object.entries(TEXT.app.languages).map(([value, label]) => ({ value: value as Language, label }));

/** The chosen language, and a sheet to choose another. */
export function LanguageControl({ value, onChange }: { value: Language; onChange: (language: Language) => void }) {
  const [open, setOpen] = useState(false);
  const name = TEXT.app.languages[value];

  return (
    <>
      <Button variant="text" className="gap-1! px-2!" aria-label={TEXT.header.language(name)} onClick={() => setOpen(true)}>
        {name}
        <Icon d={CHEVRON} />
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={TEXT.app.language}>
        <ChoiceChips label={TEXT.app.chooseLanguage} options={OPTIONS} value={value} onChange={onChange} />
      </Sheet>
    </>
  );
}
