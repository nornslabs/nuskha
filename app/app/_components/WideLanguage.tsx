"use client";

import { LanguageControl } from "@/components/LanguageControl";
import type { Language } from "@/lib/records";
import { useSheet } from "../_nav/navigation";
import { useApp } from "./app-context";
import { useLanguageChange } from "./use-language-change";
import { useMinWidth } from "./use-min-width";

type WideLanguageProps = {
  /** For a screen that holds the choice until it is confirmed. Else the saved language. */
  choice?: { value: Language; onChange: (language: Language) => void };
};

function Control({ choice }: WideLanguageProps) {
  const { entry, flow } = useApp();
  const sheet = useSheet("language");
  const change = useLanguageChange();

  return (
    <LanguageControl
      // Narrowed with the sheet open, only the sheet stays.
      triggerClassName="max-tablet:hidden"
      value={choice?.value ?? flow.language}
      onChange={(next) => {
        if (choice) {
          sheet.close();
          choice.onChange(next);
          return;
        }
        // useLanguageChange closes the sheet via closeSheetThen when re-explaining.
        // Only close here when no re-explain sheet transition happens.
        if (!flow.explanation || entry.data.prescription) sheet.close();
        change(next);
      }}
      open={sheet.open}
      onOpen={() => sheet.show()}
      onClose={sheet.close}
    />
  );
}

/**
 * The language, in the top corner of a wider screen. A phone's screens do not
 * have it, but a sheet left open as the window narrows stays until closed (R8.10).
 */
export function WideLanguage(props: WideLanguageProps) {
  const wide = useMinWidth("tablet");
  const { open } = useSheet("language");
  return wide || open ? <Control {...props} /> : null;
}
