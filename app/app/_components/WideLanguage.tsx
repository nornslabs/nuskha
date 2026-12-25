"use client";

import { LanguageControl } from "@/components/LanguageControl";
import type { Language } from "@/lib/records";
import { useSheet } from "../_nav/navigation";
import { useApp } from "./app-context";
import { useMinWidth } from "./use-min-width";

type WideLanguageProps = {
  /** For a screen that holds the choice until it is confirmed. Else the saved language. */
  choice?: { value: Language; onChange: (language: Language) => void };
};

function Control({ choice }: WideLanguageProps) {
  const { entry, flow } = useApp();
  const sheet = useSheet("language");

  function change(language: Language) {
    // An explained prescription gives way to Reading while explained again, so
    // the sheet goes first, or it would stay open over that.
    if (flow.explanation && !entry.data.prescription) sheet.close();
    flow.setLanguage(language);
  }

  return (
    <LanguageControl
      value={choice?.value ?? flow.language}
      onChange={choice?.onChange ?? change}
      open={sheet.open}
      onOpen={() => sheet.show()}
      onClose={sheet.close}
    />
  );
}

/** The language, in the top corner of a wider screen. A phone's screens do not have it. */
export function WideLanguage(props: WideLanguageProps) {
  return useMinWidth("tablet") ? <Control {...props} /> : null;
}
