import type { Language } from "@/lib/records";
import { closeSheetThen } from "../_nav/navigation";
import { useApp } from "./app-context";

/** What choosing in the language sheet over a screen does. */
export function useLanguageChange() {
  const { entry, flow } = useApp();

  return (language: Language) => {
    // An explained prescription gives way to Reading, or Offline, while it is
    // explained again, so the sheet goes first or it would stay open over that.
    if (flow.explanation && !entry.data.prescription) closeSheetThen(() => flow.setLanguage(language));
    else flow.setLanguage(language);
  };
}
