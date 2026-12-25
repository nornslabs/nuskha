import { classNames } from "@/lib/design/class-names";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";

// A glimpse of the paper, not all of it: the cards below list every medicine.
// From 1100 wide the panel has the photo, and the chat does without.
const SHOWN = 3;

/** The first lines as written on the paper. An uncertain one is marked (S1). */
export function PaperSnippet({ medicines }: { medicines: readonly Medicine[] }) {
  const lines = medicines.flatMap(({ originalLine }) =>
    originalLine.value && originalLine.state !== "missing" ? [originalLine] : [],
  );
  if (lines.length === 0) return null;

  return (
    <figure
      aria-label={TEXT.medicines.paper}
      className="max-w-[85%] self-end rounded-2xl border border-hairline bg-card px-3 py-2 font-paper text-paper wrap-anywhere large:hidden"
    >
      {lines.slice(0, SHOWN).map((line, i) => (
        <p key={i} className={classNames(line.state === "check" && "text-warning")}>
          {line.value}
          {line.state === "check" && <span className="sr-only">{TEXT.medicines.unsureLine}</span>}
        </p>
      ))}
    </figure>
  );
}
