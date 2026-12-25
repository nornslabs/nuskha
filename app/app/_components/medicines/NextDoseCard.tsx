"use client";

import type { Medicine } from "@/lib/records";
import { buildDoseTimeline } from "@/lib/schedule/timeline";

export function NextDoseCard({ medicines }: { medicines: readonly Medicine[] }) {
  const timeline = buildDoseTimeline(medicines);
  if (!timeline.nextDose && timeline.confirmFirst.length === 0 && timeline.asNeeded.length === 0) {
    return null;
  }

  return (
    <section aria-label="Dose timeline" className="rounded-2xl border border-line bg-card p-3.5 text-ink">
      {timeline.nextDose && (
        <p className="text-body font-medium">{timeline.nextDose.summary}</p>
      )}
      {timeline.slots.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {timeline.slots.map((slot) => (
            <li key={slot.time24} className="text-label rounded-full border border-line px-2.5 py-1">
              {slot.timeLabel}: {slot.items.map((item) => item.medicineName).join(", ")}
            </li>
          ))}
        </ul>
      )}
      {timeline.asNeeded.length > 0 && (
        <p className="text-label mt-2 text-ink-secondary">
          Only when needed: {timeline.asNeeded.join(", ")}
        </p>
      )}
      {timeline.confirmFirst.length > 0 && (
        <p className="text-label mt-2 text-warning">
          Confirm with pharmacist before scheduling: {timeline.confirmFirst.join(", ")}
        </p>
      )}
    </section>
  );
}
