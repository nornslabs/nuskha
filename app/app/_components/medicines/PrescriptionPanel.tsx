"use client";

// The panel beside the chat on a large screen (R8.3).
import { TEXT } from "@/lib/text";
import { EveryDay } from "./EveryDay";
import { PanelPhoto } from "./PanelPhoto";
import { useShown } from "./PrescriptionScreen";

export function PrescriptionPanel() {
  const shown = useShown();
  if (!shown) return null;

  return (
    <aside
      aria-label={TEXT.panel.label}
      className="sticky top-0 flex h-dvh w-84 shrink-0 flex-col gap-4 overflow-y-auto border-l border-hairline bg-card/50 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+0.875rem)] wrap-anywhere"
    >
      {/* Sample data has no photo of its own. */}
      {shown.scan && <PanelPhoto id={shown.scan.id} />}
      {/* With nothing read, "Nothing" at each time would say the patient takes nothing. */}
      {shown.medicines.length > 0 && <EveryDay medicines={shown.medicines} />}
      <p lang={shown.language.slice(0, 2)} className="mt-auto text-safety text-ink-secondary">
        {shown.safetyLine || TEXT.safetyLine}
      </p>
    </aside>
  );
}
