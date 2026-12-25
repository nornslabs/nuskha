"use client";

import type { Language } from "@/lib/records";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import { Button } from "./design/Button";
import { ChoiceChips } from "./design/ChoiceChips";
import { Icon } from "./design/Icon";
import { Sheet } from "./design/Sheet";

const CHEVRON = "M6 9l6 6 6-6";
const OPTIONS = Object.entries(TEXT.app.languages).map(([value, label]) => ({ value: value as Language, label }));

export type LanguageControlProps = {
  value: Language;
  onChange: (language: Language) => void;
  /** Whether the sheet shows. The caller holds it, so Back can close it. */
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** For where the button shows. The sheet is not affected. */
  triggerClassName?: string;
};

/** The chosen language, and a sheet to choose another. */
export function LanguageControl({ value, onChange, open, onOpen, onClose, triggerClassName }: LanguageControlProps) {
  const name = TEXT.app.languages[value];

  return (
    <>
      <Button variant="text" className={classNames("gap-1! px-2!", triggerClassName)} aria-label={TEXT.header.language(name)} onClick={onOpen}>
        {name}
        <Icon d={CHEVRON} />
      </Button>
      <Sheet open={open} onClose={onClose} title={TEXT.app.language}>
        <ChoiceChips label={TEXT.app.chooseLanguage} options={OPTIONS} value={value} onChange={onChange} />
      </Sheet>
    </>
  );
}
