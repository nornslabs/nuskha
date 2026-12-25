import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";

const englishNames = TEXT.language.englishNames;

/** Every language: its English name, with its own script under it. */
export const LANGUAGE_OPTIONS = (Object.keys(englishNames) as Language[]).map((value) => ({
  value,
  label: (
    <span className="flex min-w-0 flex-col leading-snug">
      {englishNames[value]}
      {value !== "en-IN" && (
        <span lang={value.slice(0, 2)} className="text-safety">
          {TEXT.app.languages[value]}
        </span>
      )}
    </span>
  ),
}));
