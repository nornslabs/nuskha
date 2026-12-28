import type { Language } from "@/lib/records";
import { useApp } from "./app-context";

/** What choosing in the language sheet over a screen does. */
export function useLanguageChange() {
  const { flow } = useApp();

  return (language: Language) => {
    flow.setLanguage(language);
  };
}
